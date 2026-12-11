using System;
using System.Globalization;
using System.Runtime.InteropServices;

internal static class InputHelper
{
    private const uint INPUT_MOUSE = 0;
    private const uint INPUT_KEYBOARD = 1;

    private const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
    private const uint MOUSEEVENTF_LEFTUP = 0x0004;
    private const uint MOUSEEVENTF_RIGHTDOWN = 0x0008;
    private const uint MOUSEEVENTF_RIGHTUP = 0x0010;
    private const uint MOUSEEVENTF_MIDDLEDOWN = 0x0020;
    private const uint MOUSEEVENTF_MIDDLEUP = 0x0040;
    private const uint MOUSEEVENTF_XDOWN = 0x0080;
    private const uint MOUSEEVENTF_XUP = 0x0100;
    private const uint MOUSEEVENTF_WHEEL = 0x0800;

    private const uint KEYEVENTF_EXTENDEDKEY = 0x0001;
    private const uint KEYEVENTF_KEYUP = 0x0002;

    [StructLayout(LayoutKind.Sequential)]
    private struct MOUSEINPUT
    {
        public int dx;
        public int dy;
        public uint mouseData;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct KEYBDINPUT
    {
        public ushort wVk;
        public ushort wScan;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Explicit)]
    private struct INPUTUNION
    {
        [FieldOffset(0)]
        public MOUSEINPUT mi;

        [FieldOffset(0)]
        public KEYBDINPUT ki;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct INPUT
    {
        public uint type;
        public INPUTUNION u;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct POINT
    {
        public int X;
        public int Y;
    }

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

    [DllImport("user32.dll")]
    private static extern bool SetCursorPos(int x, int y);

    [DllImport("user32.dll")]
    private static extern bool GetCursorPos(out POINT point);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    private static int Main()
    {
        SetProcessDPIAware();
        string line;
        while ((line = Console.ReadLine()) != null)
        {
            if (line.Length == 0)
            {
                continue;
            }

            try
            {
                Dispatch(line);
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine("input-helper: " + ex.Message);
            }
        }

        return 0;
    }

    private static void Dispatch(string line)
    {
        string[] parts = line.Split(' ');
        switch (parts[0])
        {
            case "move":
                MoveCursor(Int(parts[1]), Int(parts[2]));
                break;
            case "mdown":
                MouseButton(Int(parts[1]), true);
                break;
            case "mup":
                MouseButton(Int(parts[1]), false);
                break;
            case "wheel":
                SendMouse(MOUSEEVENTF_WHEEL, Int(parts[1]));
                break;
            case "kdown":
                SendKey(UShort(parts[1]), Int(parts[2]) != 0, false);
                break;
            case "kup":
                SendKey(UShort(parts[1]), Int(parts[2]) != 0, true);
                break;
        }
    }

    private static void MoveCursor(int x, int y)
    {
        POINT current;
        // Skipping a no-op move stops the cursor echoing back through a controlling window that sits on the shared screen.
        if (GetCursorPos(out current) && Math.Abs(current.X - x) <= 1 && Math.Abs(current.Y - y) <= 1)
        {
            return;
        }

        SetCursorPos(x, y);
    }

    private static void MouseButton(int button, bool down)
    {
        uint flags;
        int data = 0;
        switch (button)
        {
            case 0:
                flags = down ? MOUSEEVENTF_LEFTDOWN : MOUSEEVENTF_LEFTUP;
                break;
            case 1:
                flags = down ? MOUSEEVENTF_MIDDLEDOWN : MOUSEEVENTF_MIDDLEUP;
                break;
            case 2:
                flags = down ? MOUSEEVENTF_RIGHTDOWN : MOUSEEVENTF_RIGHTUP;
                break;
            case 3:
                flags = down ? MOUSEEVENTF_XDOWN : MOUSEEVENTF_XUP;
                data = 1;
                break;
            case 4:
                flags = down ? MOUSEEVENTF_XDOWN : MOUSEEVENTF_XUP;
                data = 2;
                break;
            default:
                return;
        }

        SendMouse(flags, data);
    }

    private static void SendMouse(uint flags, int mouseData)
    {
        INPUT[] inputs = new INPUT[1];
        inputs[0].type = INPUT_MOUSE;
        inputs[0].u.mi.dx = 0;
        inputs[0].u.mi.dy = 0;
        inputs[0].u.mi.mouseData = unchecked((uint)mouseData);
        inputs[0].u.mi.dwFlags = flags;
        inputs[0].u.mi.time = 0;
        inputs[0].u.mi.dwExtraInfo = IntPtr.Zero;
        SendInput(1, inputs, Marshal.SizeOf(typeof(INPUT)));
    }

    private static void SendKey(ushort virtualKey, bool extended, bool up)
    {
        INPUT[] inputs = new INPUT[1];
        inputs[0].type = INPUT_KEYBOARD;
        inputs[0].u.ki.wVk = virtualKey;
        inputs[0].u.ki.wScan = 0;
        inputs[0].u.ki.dwFlags = (extended ? KEYEVENTF_EXTENDEDKEY : 0) | (up ? KEYEVENTF_KEYUP : 0);
        inputs[0].u.ki.time = 0;
        inputs[0].u.ki.dwExtraInfo = IntPtr.Zero;
        SendInput(1, inputs, Marshal.SizeOf(typeof(INPUT)));
    }

    private static int Int(string value)
    {
        return int.Parse(value, CultureInfo.InvariantCulture);
    }

    private static ushort UShort(string value)
    {
        return ushort.Parse(value, CultureInfo.InvariantCulture);
    }
}
