import { createHash, randomInt } from 'node:crypto';
import mongoose, { Schema, type Model } from 'mongoose';

export interface DeviceRecord {
  id: string;
  tokenHash: string;
  name: string;
  lastSeen: Date;
}

const deviceSchema = new Schema<DeviceRecord>(
  {
    id: { type: String, required: true, unique: true, index: true },
    tokenHash: { type: String, required: true },
    name: { type: String, required: true },
    lastSeen: { type: Date, required: true },
  },
  { collection: 'devices', versionKey: false },
);

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export class DeviceStore {
  private constructor(
    private readonly model: Model<DeviceRecord> | null,
    private readonly memory: Map<string, DeviceRecord>,
  ) {}

  static async create(): Promise<DeviceStore> {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      console.log('[store] MONGODB_URI not set - using in-memory device store');
      return new DeviceStore(null, new Map());
    }

    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
      const model =
        (mongoose.models.Device as Model<DeviceRecord> | undefined) ??
        mongoose.model<DeviceRecord>('Device', deviceSchema);
      await model.init();
      console.log('[store] connected to MongoDB');
      return new DeviceStore(model, new Map());
    } catch (error) {
      console.warn('[store] MongoDB unavailable - using in-memory device store:', (error as Error).message);
      return new DeviceStore(null, new Map());
    }
  }

  async find(id: string): Promise<DeviceRecord | null> {
    if (this.model) {
      return (await this.model.findOne({ id }).lean()) ?? null;
    }
    return this.memory.get(id) ?? null;
  }

  async create(id: string, tokenHash: string, name: string): Promise<DeviceRecord> {
    const record: DeviceRecord = { id, tokenHash, name, lastSeen: new Date() };
    if (this.model) {
      await this.model.create(record);
      return record;
    }
    this.memory.set(id, record);
    return record;
  }

  async touch(id: string, name: string): Promise<void> {
    if (this.model) {
      await this.model.updateOne({ id }, { name, lastSeen: new Date() });
      return;
    }
    const record = this.memory.get(id);
    if (record) {
      record.name = name;
      record.lastSeen = new Date();
    }
  }

  async generateId(): Promise<string> {
    for (;;) {
      const id = String(randomInt(100_000_000, 1_000_000_000));
      if (!(await this.find(id))) {
        return id;
      }
    }
  }
}
