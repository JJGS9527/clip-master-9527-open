# SPDX-License-Identifier: GPL-3.0-or-later
"""Expose the bundled panel for this Blender session only."""
import bpy
import sys
from pathlib import Path
if not hasattr(bpy.types.Scene,'dashan'):
    old_cache=sys.dont_write_bytecode
    sys.dont_write_bytecode=True
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    try:
        import dashan_2d
        dashan_2d.register()
    finally:
        sys.path.pop(0)
        sys.dont_write_bytecode=old_cache


def focus_panel():
    screen=bpy.context.screen
    if screen:
        for area in screen.areas:
            if area.type!='VIEW_3D':
                continue
            area.spaces.active.show_region_ui=True
            for region in area.regions:
                if region.type=='UI':
                    try:
                        region.active_panel_category='猪大山 2D'
                    except (TypeError,RuntimeError):
                        pass
            area.tag_redraw()


if not bpy.app.background:
    bpy.app.timers.register(focus_panel,first_interval=.5)
