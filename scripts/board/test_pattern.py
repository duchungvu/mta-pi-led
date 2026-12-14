#!/usr/bin/env python3
"""Send offline diagnostic patterns to the panel. Run on the Pi with sudo."""

from __future__ import annotations

import argparse
import math
import sys
import time
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from mta_pi_led.board.hardware import create_matrix_options, load_rgbmatrix_bindings
from mta_pi_led.board.settings import Config

SOLID_PATTERNS = (
    ("RED", Config.Colors.RED),
    ("GREEN", Config.Colors.GREEN),
    ("BLUE", Config.Colors.BLUE),
    ("WHITE", Config.Colors.WHITE),
)
DEFAULT_SECONDS = 2.0
DEFAULT_CYCLES = 3
DEFAULT_TILE_SIZE = 4


def run_patterns(matrix, seconds: float, cycles: int, tile_size: int) -> None:
    """Render buffered frames, clearing the panel on completion or interruption."""
    try:
        canvas = matrix.CreateFrameCanvas()
        for cycle in range(cycles):
            for name, color in SOLID_PATTERNS:
                print(f"Cycle {cycle + 1}/{cycles}: {name}", flush=True)
                canvas.Fill(*color)
                canvas = matrix.SwapOnVSync(canvas)
                time.sleep(seconds)

            print(f"Cycle {cycle + 1}/{cycles}: CHECKERBOARD", flush=True)
            canvas.Clear()
            for y in range(matrix.height):
                for x in range(matrix.width):
                    if (x // tile_size + y // tile_size) % 2 == 0:
                        canvas.SetPixel(x, y, *Config.Colors.WHITE)
            canvas = matrix.SwapOnVSync(canvas)
            time.sleep(seconds)
    finally:
        matrix.Clear()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seconds", type=float, default=DEFAULT_SECONDS,
                        help="Seconds per pattern (default: %(default)s)")
    parser.add_argument("--cycles", type=int, default=DEFAULT_CYCLES,
                        help="Number of repetitions (default: %(default)s)")
    parser.add_argument("--tile-size", type=int, default=DEFAULT_TILE_SIZE,
                        help="Checkerboard square width in pixels (default: %(default)s)")
    parser.add_argument("--brightness", type=int, default=Config.Hardware.BRIGHTNESS,
                        help="Brightness percentage, 1–100 (default: %(default)s)")
    args = parser.parse_args()
    if not math.isfinite(args.seconds) or args.seconds <= 0:
        parser.error("--seconds must be finite and greater than zero")
    if args.cycles <= 0 or args.tile_size <= 0:
        parser.error("--cycles and --tile-size must be greater than zero")
    if not 1 <= args.brightness <= 100:
        parser.error("--brightness must be between 1 and 100")

    print("Stop the normal board display before running this test.", flush=True)
    try:
        RGBMatrix, RGBMatrixOptions, _ = load_rgbmatrix_bindings()
        options = create_matrix_options(RGBMatrixOptions, args.brightness)
        matrix = RGBMatrix(options=options)
        print(f"Sending {options.cols}x{options.rows} patterns at "
              f"{options.brightness}% brightness. Press Ctrl+C to stop.", flush=True)
        print("Driver initialization does not confirm the panel is connected.", flush=True)
        run_patterns(matrix, args.seconds, args.cycles, args.tile_size)
    except KeyboardInterrupt:
        print("\nTest stopped; panel cleared.", flush=True)
        return 130
    except Exception as exc:
        print(f"Test failed: {exc}", file=sys.stderr)
        print("Run on the Raspberry Pi with sudo and the RGB matrix driver installed.",
              file=sys.stderr)
        return 1

    print("Test finished; panel cleared. Restart the normal board when ready.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
