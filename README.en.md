# Shift calendar

[简体中文](README.md)

A month calendar of your shifts: just Day, Night and Rest by default, with other shifts, colours and the rota cycle all set up by you in Settings; fill a whole year in one go and see work vs rest at a glance.

## How to use

- **Shifts**: only Day, Night and Rest come by default. Tap the settings gear at the top right of the plugin page (or Settings → Plugins → Shift calendar → Settings) to open the host settings page and rename, recolour, mark as work or rest, add or remove shifts. Tap a colour dot to open the palette: the theme default, NextTodo's 14 preset colours, and a custom picker (saturation/value box, hue slider, hex and RGB inputs; text on the swatch picks dark or light automatically). Renaming also rewrites old days.
- **Cycle rota**: the default repeats Day → Night → Rest. In Settings tap “Cycle rota” for two steps to make it your own: build the smallest cycle from shift tags (tap a shift to add it, × on a tag to remove it, repeats allowed, e.g. Day Night Off Off); pick which shift is today, check the month preview, tap “Generate to calendar” to choose the cycle, then tap “Save” at the top right to fill a year from today with it.
- **Tap a day**: lists that day's shifts, with “Change shift”; an empty day offers “Add shift”.
- **Week starts on**: in Settings you can pick which weekday starts the week (Monday by default); the calendar and cycle preview columns follow it.
- **Saving settings**: edits in Settings are kept as a draft and aren't written on every tap; tap “Save” at the top right of the settings page to apply them (a note beside the button says edits only apply after saving, and closing without saving discards them). The settings page is opened by NextTodo itself (a separate dialog/page).
- **Reminder**: in Settings, turn on “Remind the day before” and pick a time — every day at that time a notification tells you the next day's shift. Note: for that day's reminder, NextTodo needs to have been opened the day before (the plugin's background page tops up the queue every 30 minutes; NextTodo queues at most 20 notifications per plugin). If NextTodo stays fully closed all day, open the Shift calendar plugin once the day before.
- **Shift card on Up next**: toggle “Show at the top of Up next” under Display at the top of the NextTodo settings gear dialog (or in the plugin’s detail page, per device). A soft card like the weather one appears at the top of Up next: a small “Shift calendar” on the first line and “Today: X · Tomorrow: Y” on the second (days without a saved shift fall back to the rota).
