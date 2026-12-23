# OSM Field Map

Take Overpass query results into the field to see where OpenStreetMap needs better data.
Android first; the same code builds for iOS.

## Use it

1. On your computer, with your local Overpass server running, export a query:

       tools/osmfield -n "Benches" ~/benchcolors.overpassql
       tools/osmfield -n "Cafe hours" --check opening_hours amenity=cafe

   Files are saved in `~/osmfield-exports`.
2. Copy the `.osmfield.json` files to your phone.
3. In the app: **Layers > Add query files**.

In **Layers** you can show, sort, reorder, rename and delete queries, and change what
each colour means. **Legend** lists the colours with a count for each.

Plain Overpass JSON (`[out:json]` with `out center;` or `out geom;`) also imports.

## Offline

Saved queries and your location work without internet. The background map needs a
connection, apart from areas the phone happens to have cached.

## Build

Needs Node 22+, JDK 21 and the Android SDK (platform 36), with `ANDROID_HOME` set.

    npm ci
    npm run apk

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

For iOS you need a Mac with Xcode: `npm ci && npm run sync && npx cap open ios`.

## Credits

Map data and tiles © OpenStreetMap contributors. Uses [Leaflet](https://leafletjs.com/)
(licence in `www/vendor/LICENSE`) and [Capacitor](https://capacitorjs.com/).
