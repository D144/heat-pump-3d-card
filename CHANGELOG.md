# Changelog

## 1.2.0

A new 2D view that shows your whole installation, moving.

- **The whole plant in 2D.** **Show 2D** now draws every main part of your plant: outdoor and indoor unit or boiler, hot water, buffer or header, valves, pumps, and every room with its radiators, underfloor heating or fan coils. It replaces the old boxes with text.
- **It moves with your sensors.** Water runs only through the pipes that are active, warm in orange and cool in blue, and it changes color as it passes through each room. Fans, pumps and flames turn on with the equipment. With no data the drawing stays grey and still.
- **Made for every screen.** The drawing rearranges itself for tablets and phones, and follows your light or dark theme.
- **Tap for history.** Tap a device or a room to open its sensor's history, as in 3D.
- **Details as text.** The active route, pumps and rooms are also listed as text under the drawing.
- **Correct titles.** Plants with a buffer and heating-only plants are now named correctly in the 2D view.

If your device cannot show 3D, the card opens this drawing by itself. Nothing to change in your configuration.

## 1.2.0-beta.2

**Beta: fixes to the new 2D view, from your feedback.**

- **Rooms are properly connected.** Supply and return pipes now reach the underfloor coil, radiator or fan coil itself. Before, they stopped at the edge of the room's box.
- **Water cools on its way through a room.** The water changes from orange to blue inside each underfloor coil, radiator and fan coil. When cooling, it goes from deep to light blue.
- **No flow towards closed rooms.** The pipe past the last open room is now grey and still.

Nothing to change in your configuration.

## 1.2.0-beta.1

**Beta: please try the new 2D view and tell us what you see.**

A new 2D view that shows your whole installation, moving.

- **The whole plant in 2D.** **Show 2D** now draws every main part of your plant: outdoor and indoor unit or boiler, hot water, buffer or header, valves, pumps, and every room with its radiators, underfloor heating or fan coils. It replaces the old boxes with text.
- **It moves with your sensors.** Water runs only through the pipes that are active, warm in orange and cool in blue. Fans, pumps and flames turn on with the equipment. With no data the drawing stays grey and still.
- **Made for every screen.** The drawing rearranges itself for tablets and phones, and follows your light or dark theme.
- **Tap for history.** Tap a device or a room to open its sensor's history, as in 3D.
- **Details as text.** The active route, pumps and rooms are also listed as text under the drawing.
- **Correct titles.** Plants with a buffer and heating-only plants are now named correctly in the 2D view.

If your device cannot show 3D, the card opens this drawing by itself. Nothing to change in your configuration.

## 1.1.0

Move the 3D picture and keep the view you like.

- **Move the picture.** Drag with two fingers on a tablet or phone, or with the right mouse button. For example, drag down to bring the model away from the headline numbers. Turning and zooming work as before.
- **Save the view.** The new **Save view** button (a pin on narrower cards) keeps the angle, zoom and position on this device. The card opens there after a refresh, and **Reset view** returns there. Select the button again to forget the saved view.
- **Same starting view for everyone (optional).** In the visual editor, **Default 3D view** copies the view saved on your device into the card. It can also be written in YAML under `camera:`. A view saved on a device wins on that device.
- **Pinching no longer opens a sensor's history by accident.**

Nothing to change in your configuration: without a saved view the card looks as before.

## 1.0.1

Easier to read on tablets and in narrow dashboard columns.

- **The 3D model sits lower on narrower cards.** The back wall no longer covers heat output, COP and electricity, and the empty space at the bottom is used.
- **One status line at the bottom left.** On cards up to 760 px wide, the status badge and the sentence are now a single line beside the buttons (above them on phones), for example "● Heating the house". They no longer hide the outdoor unit and its temperature.
- **Brighter text.** The headline numbers and all labels have stronger contrast, at every card width.
- **No more overlapping labels at half-tablet width.** Cards up to 760 px wide show only the outdoor, flow and return temperatures on the model, as phones already did. Widen the card to see the hot water, buffer and room labels.

Nothing to change in your configuration.
