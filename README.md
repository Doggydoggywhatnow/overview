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

Saved queries and your location always work without internet. For the background map,
make a map file on your computer (needs Docker):

    tools/osmbasemap                                   # Humboldt and Trinity, about 50 MB
    tools/osmbasemap -124.50,40.00,-123.40,41.47 name  # any west,south,east,north box

Copy the `.pmtiles` file to your phone, then **Layers > Add offline map**.
It comes from the [Protomaps](https://protomaps.com) daily build of OpenStreetMap.

## Build

Needs Node 22+, JDK 21 and the Android SDK (platform 36), with `ANDROID_HOME` set.

    npm ci
    npm run apk

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

For iOS you need a Mac with Xcode: `npm ci && npm run sync && npx cap open ios`.

## Credits

Map data and tiles © OpenStreetMap contributors. Uses [Leaflet](https://leafletjs.com/)
and [protomaps-leaflet](https://github.com/protomaps/protomaps-leaflet)
(Leaflet and protomaps-leaflet licences in `www/vendor/`; pmtiles is BSD-3-Clause, by Protomaps) and [Capacitor](https://capacitorjs.com/).
