# Shift calendar

[简体中文](README.md)

A month calendar of your shifts: just Day, Night and Rest by default, with other shifts, colours and the rota cycle all set up by you in Settings; fill a whole year in one go and see work vs rest at a glance. Your shifts are also marked on NextTodo's own calendar and shown in the sidebar, at the top of Up next, under the calendar, in the menu bar panel and on a card.

## How to use

- **Browse the month**: arrows turn the month; tap a day to list its shifts below and choose “Change shift” or “Add shift”. Empty days show the rota's guess in a lighter colour.
- **Marks on NextTodo's calendar**: days saved in the calendar get their shift's name under the date in NextTodo's own calendar (up to 4 characters). Only days actually written are marked, not the rota's guesses; renaming a shift or laying days out again updates the marks within a minute.
- **Sidebar**: the plugin's item shows today's shift at its end.
- **Panels**: place them at the top of Up next, in the desktop menu bar panel, or under the calendar's month. At the top of Up next is a seven-day strip: each column shows the weekday, date, weather (when a city is chosen) and that day's shift pill; the menu bar panel shows “Today: X · Tomorrow: Y”; under the calendar it shows the shift of the day selected there.
- **Card**: other plugins' pages, the menu bar panel and desktop/phone widgets can show the same seven-day strip as “Up next”, with dates and shifts, plus weather and temperatures when a city is configured.
- **Reminder**: turn on “Day before” and pick a time — every day at that time a notification tells you the next day's shift.

## Settings

Tap the NextTodo settings gear at the top right of the plugin page (or Settings → Plugins → Shift calendar → Settings); per-device switches for the Up next, menu bar and calendar panels live under Display on the plugin's detail page.

- **Shifts**: Day, Night and Rest by default. Rename, recolour, mark as work or rest, add or remove shifts (up to 12, names up to 8 characters). Tap a colour dot for the palette: theme default, 14 presets, and a custom picker (box, hue bar, hex and RGB). Renaming rewrites old days.
- **Cycle rota**: repeats Day → Night → Rest by default. Tap “Cycle rota” for two steps: build the smallest cycle from shift tags (repeats allowed), pick today's shift, check the preview and tap “Generate to calendar”.
- **Reminder**: a switch and a time (20:00 by default). When on, reminds you of the next day's shift at that time.
- **Week starts on**: which weekday starts the calendar columns, Monday by default.
- **Weather (top of Up next)**: pick a city for the week strip — type a city name and tap “Search”, then tap a result; on a phone “Use current location” works too. The background refreshes the 7-day forecast every 30 minutes (sky, conditions, low~high). Tap “No weather” to show shifts only.
- **Saving**: a prominent “Save” button sits at the top of Settings. Edits stay a draft until you tap it, then are written in one batch — trying colours, renaming or toggling repeatedly writes nothing until Save, so it never trips NextTodo's 60-writes-per-minute limit; closing without saving discards them.

## Permissions

- **Notifications** (`notify`): only used to send the local “day before” reminder when its time comes.
- **Network** (`network`): the plugin connects only when you search for a city, use your current location or fetch a forecast for a saved location. Tapping “Search” sends the city name you entered to Open-Meteo (`geocoding-api.open-meteo.com`) before you select a city. Once you save a location, the plugin sends its coordinates to Open-Meteo (`api.open-meteo.com`) to fetch and periodically refresh the 7-day forecast.
- **Location** (`location`): the plugin reads your device’s location only when you tap “Use current location” on your phone. It rounds latitude and longitude to two decimal places before sending them to BigDataCloud (`api.bigdatacloud.net`) to look up the city name. If you save this location, the plugin uses the same rounded coordinates for Open-Meteo forecasts.
- These requests do not send your tasks or shift schedule to third parties.

## FAQ

- **Reminder didn't arrive?** The day's reminder needs NextTodo to have been opened the day before (the plugin's background tops the queue up every 30 minutes, capped at 20 queued notifications by NextTodo); if NextTodo stays closed all day, open the Shift calendar plugin once the day before. Browsers don't show system notifications — use the phone or desktop app.
- **Why do some days have no mark on NextTodo's calendar?** Only days saved in the calendar are marked, not the rota's guesses. Generate to the calendar in Settings, or pick a shift on that day by hand.
- **How are mark colours chosen?** NextTodo's marks have four colours: shifts map onto them by their preset tone; a shift with a custom colour gets a grey mark.
- **No weather on the strip?** Choose a weather city in Settings and tap “Save”; the background needs a few seconds to fetch after that. Offline shows the last forecast; it only stays blank if nothing was fetched by the next day.
- **See a day's shift quickly?** Tap a day in NextTodo's calendar and the panel under it shows that day's shift.
- **Which NextTodo version is needed?** 1.7.1448 or newer (plugin API 1.7).
