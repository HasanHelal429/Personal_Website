---
layout: page
title: A Year of Weather on a Simulated Earth
description: "A global atmosphere model started from real weather, run for a year beside what actually happened, then a year past today. Spin the globe to compare them."
img: assets/img/projects/climate-model/thumb.png
importance: 1
category: Climate Science
related_publications: false
---

This is a global atmosphere simulation running on a laptop. It starts from the
real weather of 26 December 2025, runs for a year, and is compared day by day
with what actually happened. A second run starts from the weather of 26 December
2026 and carries on for another year.

<iframe
  src="{{ '/assets/html/climate-globe/index.html' | relative_url }}"
  title="Interactive globe of observed and simulated weather"
  loading="lazy"
  style="width: 100%; height: 720px; border: 0; border-radius: 8px"
></iframe>

<div class="caption">
    Drag to rotate, scroll to zoom, hover to read a value, and press Play to step through the days. The Data menu switches between observations, the simulation, the difference between them, and the coming year. <a href="{{ '/assets/html/climate-globe/index.html' | relative_url }}" target="_blank">Open it full screen.</a>
</div>

## What is being simulated

The atmosphere is divided into columns about 1.9° apart, each with 8 layers.
The model moves air according to the fluid equations on a rotating sphere, then
adds what happens inside each column: sunlight and infrared radiation, exchange
of heat and moisture with land and ocean, turbulence, convection, clouds, rain,
snow and sea ice. Nothing tells it to make jet streams or storms. They appear
because the tropics receive more sunlight than the poles and the planet rotates.

The model itself is [SpeedyWeather.jl](https://github.com/SpeedyWeather/SpeedyWeather.jl),
an open-source atmosphere model written in Julia. What I added is the real
starting weather, the calibration, the year-long comparison and this globe.
The starting winds, temperature, humidity, pressure, sea ice and snow come from
NOAA's Global Forecast System (GFS). Sea temperatures follow observed monthly
averages, and CO₂ is held at 425 ppm.

## How close does it get?

**Weather** stays on track for about a week. Over the mid-latitudes, the
simulated pressure pattern is closer to reality than a randomly chosen day from
the same season for the first 7 days. After that the storms are in the wrong
places, because small errors in the starting state keep growing.

**Climate** holds up over the whole year:

| Average, 26 Dec 2025 to 25 Dec 2026 | Simulated | GFS  |
| ----------------------------------- | --------- | ---- |
| Surface air temperature (°C)        | 14.6      | 15.0 |
| Rain and snow (mm per day)          | 3.11      | 2.95 |

The typical error in a location's annual temperature is 2.1 °C.

With its default settings the model ran 3.3 °C too cold and produced too little
rain. The ocean was passing too little heat and moisture to the air. I raised
that exchange rate and made clouds slightly less reflective, using January to
April 2026 for the calibration, so those months are not an independent test.
The error in annual temperatures roughly halved.

## Hadley cells and jet streams

Sunlight heats the tropics most, so air rises there, moves toward the poles high
up, sinks in the subtropics and returns along the ground. These loops are the
Hadley cells. Below is a north-to-south slice through the atmosphere, averaged
around the whole globe, with dots carried by the simulated and observed winds.

<iframe
  src="{{ '/assets/html/climate-hadley/index.html' | relative_url }}"
  title="Animated cross-section of the Hadley cells and jet streams"
  loading="lazy"
  style="width: 100%; height: 820px; border: 0; border-radius: 8px"
></iframe>

<div class="caption">
    Watch the tropical loops swap direction between January and July. Drag the slider to hold one month. <a href="{{ '/assets/html/climate-hadley/index.html' | relative_url }}" target="_blank">Open it full screen.</a>
</div>

The model finds the loops and moves them with the seasons, but its tropical
circulation is only about half as strong as observed. Its northern winter jet
stream also sits too far north. This view comes from a separate run on a coarser
grid, about 3.8°, and the observed winds are 72 snapshots spread through 2026.

## Where it falls short

- Antarctica and the surrounding ocean are about 2.7 °C too warm.
- Eight layers and a coarse grid blur mountain ranges and small storm systems.
- There are no ocean currents and no El Niño.
- The "observed" rain is itself a short forecast by GFS, not a direct measurement.
- The coming year is **not a forecast**. With fixed CO₂ and average sea
  temperatures, it shows one plausible year of weather, not what 2027 will be.
