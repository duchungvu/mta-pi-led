"""Shared, lazily loaded Raspberry Pi matrix initialization."""

from __future__ import annotations

import sys
from typing import Any

from mta_pi_led.board.settings import Config, RGB_MATRIX_BINDINGS_PATH

_RGBMATRIX_BINDINGS: tuple[Any, Any, Any] | None = None


def load_rgbmatrix_bindings() -> tuple[Any, Any, Any]:
    """Import Pi-only bindings only when a display is actually requested."""
    global _RGBMATRIX_BINDINGS
    if _RGBMATRIX_BINDINGS is None:
        if RGB_MATRIX_BINDINGS_PATH not in sys.path:
            sys.path.append(RGB_MATRIX_BINDINGS_PATH)
        from rgbmatrix import RGBMatrix, RGBMatrixOptions, graphics

        _RGBMATRIX_BINDINGS = (RGBMatrix, RGBMatrixOptions, graphics)
    return _RGBMATRIX_BINDINGS


def create_matrix_options(options_class: Any, brightness: int | None = None) -> Any:
    """Use the same hardware settings for the board and diagnostic patterns."""
    options = options_class()
    options.rows = Config.Hardware.ROWS
    options.cols = Config.Hardware.COLS
    options.hardware_mapping = Config.Hardware.MAPPING
    options.gpio_slowdown = Config.Hardware.GPIO_SLOWDOWN
    options.brightness = Config.Hardware.BRIGHTNESS if brightness is None else brightness
    return options
