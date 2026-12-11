/* =========================================
   1. CONFIGURATION
========================================= */

// Cesium token
Cesium.Ion.defaultAccessToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJub25jZSI6Il9URTg4enQ2NDhJb2t4bkwiLCJqdGkiOiI5MGM4NWY0MS0zMTAwLTQzYjEtYTIwOS0wNjRmMWZlMDQ4ZWMiLCJzdWIiOiJkdWNrX2ZpdmVtIiwiaXNzIjoiaHR0cHM6Ly9hcGkuY2VzaXVtLmNvbSIsImF1ZCI6IlByb2plY3QgRnV0dXJlIEdsb2JlIFYyIiwiaWF0IjoxNzk2OTAwNjUxfQ.Nh0OSOqmI3JhRy0sV5ymtqSrZH9LpF3uiXIn_81qLFQ";

// Cloudflare AI backend
const BACKEND_URL =
  "https://time-machine-backend.jeghadderskole1234.workers.dev";

const FUTURE_START_YEAR = 2027;
const CLOSE_UP_HEIGHT = 1500000;


/* =========================================
   2. CESIUM EARTH
========================================= */

const viewer = new Cesium.Viewer("cesiumContainer", {
  terrain: Cesium.Terrain.fromWorldTerrain(),
  animation: false,
  timeline: false,
  baseLayerPicker: false,
  geocoder: false,
  homeButton: true,
  sceneModePicker: false,
  navigationHelpButton: false,
  fullscreenButton: false,
  infoBox: false,
  selectionIndicator: false
});

const cameraController =
  viewer.scene.screenSpaceCameraController;

cameraController.enableZoom = true;
cameraController.enableRotate = true;
cameraController.enableTilt = true;
cameraController.enableLook = true;

viewer.scene.globe.enableLighting = true;


/* =========================================
   3. HTML ELEMENTS
========================================= */

const yearSlider = document.getElementById("yearSlider");
const yearDisplay = document.getElementById("yearDisplay");
const eraLabel = document.getElementById("eraLabel");

const infoTitle = document.getElementById("infoTitle");
const infoDescription =
  document.getElementById("infoDescription");

const disclaimer = document.getElementById("disclaimer");

const backButton = document.getElementById("backButton");
const forwardButton = document.getElementById("forwardButton");
const playButton = document.getElementById("playButton");

const locationStatus =
  document.getElementById("locationStatus");

const futureLoading =
  document.getElementById("futureLoading");

const imageryStatusText =
  document.getElementById("imageryStatusText");

const generateFutureButton =
  document.getElementById("generateFutureButton");


/* =========================================
   4. STATE
========================================= */

let lastCameraView = null;
let futureImageLayer = null;
let imageRequestNumber = 0;
let playInterval = null;

// Historical imagery
let historicalImageLayer = null;
let waybackReleasesPromise = null;
let historicalRequestNumber = 0;


/* =========================================
   5. HISTORICAL IMAGERY
========================================= */

async function getWaybackReleases() {
  if (!waybackReleasesPromise) {
    waybackReleasesPromise = fetch(
      "https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json"
    )
      .then(response => {
        if (!response.ok) {
          throw new Error(
            "Esri catalogue request failed (HTTP " +
            response.status + ")."
          );
        }

        return response.json();
      })
      .catch(error => {
        waybackReleasesPromise = null;
        throw error;
      });
  }

  return waybackReleasesPromise;
}


async function showHistoricalImagery(year) {
  const requestNumber = ++historicalRequestNumber;

  try {
    setImageryStatus(
      "LOADING HISTORICAL IMAGERY CATALOGUE..."
    );

    const catalogue = await getWaybackReleases();

    const releases = Object.values(catalogue)
      .map(item => {
        const title = item.itemTitle || "";

        const dateText =
          item.releaseDateLabel ||
          title.match(/\d{4}-\d{2}-\d{2}/)?.[0];

        return {
          date: dateText
            ? new Date(dateText + "T00:00:00Z")
            : null,
          url: item.itemURL,
          title: title
        };
      })
      .filter(item =>
        item.date &&
        item.url &&
        !isNaN(item.date.getTime()) &&
        item.date.getUTCFullYear() <= year
      )
      .sort((a, b) => b.date - a.date);

    if (requestNumber !== historicalRequestNumber) {
      return;
    }

    if (!releases.length) {
      setImageryStatus(
        "NO ESRI WAYBACK RELEASE FOUND FOR " + year
      );
      return;
    }

    const release = releases[0];

    const tileUrl = release.url
      .replace("{level}", "{z}")
      .replace("{row}", "{y}")
      .replace("{col}", "{x}");

    if (
      !tileUrl.includes("{z}") ||
      !tileUrl.includes("{y}") ||
      !tileUrl.includes("{x}")
    ) {
      throw new Error(
        "The Esri catalogue returned an unexpected tile URL."
      );
    }

    setImageryStatus(
      "LOADING ESRI WAYBACK RELEASE " +
      release.date.toISOString().slice(0, 10) +
      "..."
    );

    const provider = new Cesium.UrlTemplateImageryProvider({
      url: tileUrl,
      tilingScheme: new Cesium.WebMercatorTilingScheme(),
      maximumLevel: 19,
      credit: "Esri World Imagery Wayback"
    });

    if (provider.readyPromise) {
      await provider.readyPromise;
    }

    if (requestNumber !== historicalRequestNumber) {
      return;
    }

    const newLayer =
      viewer.imageryLayers.addImageryProvider(provider, 1);

    if (historicalImageLayer) {
      viewer.imageryLayers.remove(
        historicalImageLayer,
        true
      );
    }

    historicalImageLayer = newLayer;

    setImageryStatus(
      "ESRI WAYBACK RELEASE · " +
      release.date.toISOString().slice(0, 10) +
      " (RELEASE DATE, NOT NECESSARILY PHOTO DATE)"
    );

  } catch (error) {
    if (requestNumber !== historicalRequestNumber) {
      return;
    }

    console.error("Historical imagery error:", error);

    setImageryStatus(
      "HISTORICAL IMAGERY ERROR: " + error.message
    );
  }
}


function removeHistoricalImagery() {
  historicalRequestNumber++;

  if (historicalImageLayer) {
    viewer.imageryLayers.remove(
      historicalImageLayer,
      true
    );

    historicalImageLayer = null;
  }
}


/* =========================================
   6. YEAR INFORMATION
========================================= */

function getYearInformation(year) {

  if (year < 1950) {
    return {
      era: "EARLY 20TH CENTURY",
      title: "A changing world",
      description:
        "Explore the early twentieth century. Cities, transport, " +
        "technology and landscapes were very different from today.",
      note:
        "Historical overview only. Historical maps and photographs " +
        "will be added as suitable datasets become available."
    };
  }

  if (year < 2000) {
    return {
      era: "LATE 20TH CENTURY",
      title: "A rapidly changing planet",
      description:
        "The second half of the twentieth century brought major " +
        "changes in urban development, transport, technology and population.",
      note:
        "Historical overview only. This is not automatically a historical satellite image."
    };
  }

  if (year <= 2026) {
    return {
      era: "PRESENT DAY",
      title: "The modern world",
      description:
        "Explore the modern Earth. Cities, infrastructure, " +
        "technology and human activity continue to transform our planet.",
      note:
        "Present-day mode. Imagery comes from configured Cesium services."
    };
  }

  if (year <= 2050) {
    return {
      era: "NEAR FUTURE",
      title: "The next generation",
      description:
        "What might the world look like in the coming decades? " +
        "Climate, technology, energy and urban development could reshape how people live.",
      note:
        "Illustrative future scenario. Not an actual photograph or prediction."
    };
  }

  return {
    era: "DISTANT FUTURE",
    title: "A possible Earth",
    description:
      "Imagine a planet with different cities, new technologies " +
      "and changing environments.",
    note:
      "Illustrative future scenario. Not an actual photograph or prediction."
  };
}


/* =========================================
   7. STATUS HELPERS
========================================= */

function setImageryStatus(message) {
  imageryStatusText.textContent = message;
}


function setLoading(isLoading) {
  futureLoading.hidden = !isLoading;

  generateFutureButton.disabled = isLoading;

  generateFutureButton.textContent = isLoading
    ? "GENERATING..."
    : "✦ GENERATE FUTURE VIEW";
}


/* =========================================
   8. REMOVE OLD FUTURE IMAGE
========================================= */

function removeFutureImage() {
  imageRequestNumber++;

  if (futureImageLayer) {
    viewer.imageryLayers.remove(futureImageLayer);
    futureImageLayer = null;
  }

  setLoading(false);
}


/* =========================================
   9. IMAGE GEOGRAPHIC AREA
========================================= */

function calculateImageRectangle(
  latitude,
  longitude,
  height
) {
  const halfLatitude = Math.min(
    0.75,
    Math.max(0.015, height / 111000 * 0.18)
  );

  const safeCosine = Math.max(
    0.15,
    Math.cos(Cesium.Math.toRadians(latitude))
  );

  const halfLongitude = Math.min(
    1.5,
    halfLatitude / safeCosine
  );

  const west = Math.max(
    -180,
    longitude - halfLongitude
  );

  const east = Math.min(
    180,
    longitude + halfLongitude
  );

  const south = Math.max(
    -85,
    latitude - halfLatitude
  );

  const north = Math.min(
    85,
    latitude + halfLatitude
  );

  return Cesium.Rectangle.fromDegrees(
    west,
    south,
    east,
    north
  );
}


/* =========================================
   10. FIND LOCATION UNDER SCREEN CENTRE
========================================= */

function detectCameraLocation() {
  const canvas = viewer.scene.canvas;

  const screenCenter = new Cesium.Cartesian2(
    canvas.clientWidth / 2,
    canvas.clientHeight / 2
  );

  const ray = viewer.camera.getPickRay(screenCenter);

  let worldPosition = ray
    ? viewer.scene.globe.pick(ray, viewer.scene)
    : undefined;

  if (!worldPosition) {
    worldPosition = viewer.camera.pickEllipsoid(
      screenCenter,
      viewer.scene.globe.ellipsoid
    );
  }

  if (!worldPosition) {
    lastCameraView = null;

    locationStatus.textContent =
      "Point the camera towards the Earth.";

    return;
  }

  const coordinates =
    Cesium.Cartographic.fromCartesian(worldPosition);

  const latitude =
    Cesium.Math.toDegrees(coordinates.latitude);

  const longitude =
    Cesium.Math.toDegrees(coordinates.longitude);

  const height =
    viewer.camera.positionCartographic.height;

  lastCameraView = {
    latitude,
    longitude,
    height
  };

  locationStatus.textContent =
    "Location: " +
    latitude.toFixed(3) + "°, " +
    longitude.toFixed(3) + "°" +
    " | Altitude: " +
    (height / 1000).toFixed(1) + " km";
}


/* =========================================
   11. GENERATE FUTURE IMAGE
========================================= */

async function generateFutureImage() {
  const selectedYear = Number(yearSlider.value);

  if (selectedYear < FUTURE_START_YEAR) {
    setImageryStatus(
      "SELECT A YEAR AFTER 2026"
    );
    return;
  }

  detectCameraLocation();

  if (!lastCameraView) {
    setImageryStatus(
      "POINT THE GLOBE TOWARDS EARTH"
    );
    return;
  }

  if (lastCameraView.height >= CLOSE_UP_HEIGHT) {
    setImageryStatus(
      "ZOOM CLOSER TO THE EARTH FIRST"
    );
    return;
  }

  removeFutureImage();

  const requestNumber = imageRequestNumber;

  const latitude = lastCameraView.latitude;
  const longitude = lastCameraView.longitude;
  const height = lastCameraView.height;

  const rectangle = calculateImageRectangle(
    latitude,
    longitude,
    height
  );

  setLoading(true);
  setImageryStatus("CONTACTING AI BACKEND...");

  try {
    const requestUrl = new URL(
      BACKEND_URL + "/generate"
    );

    requestUrl.searchParams.set("lat", latitude);
    requestUrl.searchParams.set("lon", longitude);
    requestUrl.searchParams.set("year", selectedYear);

    const response = await fetch(requestUrl);

    if (!response.ok) {
      throw new Error(
        "Backend returned HTTP " + response.status
      );
    }

    const data = await response.json();

    if (!data.success || !data.imageUrl) {
      throw new Error(
        data.error || "No image URL was returned."
      );
    }

    if (requestNumber !== imageRequestNumber) {
      return;
    }

    setImageryStatus(
      data.cached
        ? "LOADING SAVED IMAGE..."
        : "LOADING NEW AI IMAGE..."
    );

    const provider =
      await Cesium.SingleTileImageryProvider.fromUrl(
        data.imageUrl,
        {
          rectangle: rectangle
        }
      );

    if (requestNumber !== imageRequestNumber) {
      return;
    }

    futureImageLayer =
      viewer.imageryLayers.addImageryProvider(provider);

    futureImageLayer.alpha = 0.9;

    setImageryStatus(
      (data.cached ? "SAVED AI IMAGE" : "NEW AI IMAGE") +
      " · " + selectedYear
    );

  } catch (error) {
    console.error("Future image error:", error);

    if (requestNumber === imageRequestNumber) {
      setImageryStatus(
        "ERROR: " + error.message
      );
    }

  } finally {
    if (requestNumber === imageRequestNumber) {
      setLoading(false);
    }
  }
}


/* =========================================
   12. UPDATE YEAR
========================================= */

function updateYear() {
  const year = Number(yearSlider.value);

  yearDisplay.textContent = year;

  const information = getYearInformation(year);

  eraLabel.textContent = information.era;
  infoTitle.textContent = information.title;
  infoDescription.textContent = information.description;
  disclaimer.textContent = information.note;

  removeFutureImage();
  removeHistoricalImagery();

  if (year >= 2014 && year <= 2026) {
    showHistoricalImagery(year);

  } else if (year < 2014) {
    setImageryStatus(
      "ESRI WAYBACK STARTS IN 2014 · OLDER MAPS NOT CONNECTED YET"
    );

  } else {
    setImageryStatus(
      "READY · GENERATE FUTURE VIEW"
    );
  }
}


/* =========================================
   13. TIMELINE BUTTONS
========================================= */

yearSlider.addEventListener("input", updateYear);


backButton.addEventListener("click", function() {
  yearSlider.value = Math.max(
    1900,
    Number(yearSlider.value) - 10
  );

  updateYear();
});


forwardButton.addEventListener("click", function() {
  yearSlider.value = Math.min(
    2100,
    Number(yearSlider.value) + 10
  );

  updateYear();
});


/* =========================================
   14. PLAY AND PAUSE
========================================= */

playButton.addEventListener("click", function() {

  if (playInterval !== null) {
    clearInterval(playInterval);
    playInterval = null;

    playButton.textContent = "▶ PLAY";
    return;
  }

  playButton.textContent = "Ⅱ PAUSE";

  playInterval = setInterval(function() {
    const year = Number(yearSlider.value);

    if (year >= 2100) {
      clearInterval(playInterval);
      playInterval = null;

      playButton.textContent = "▶ PLAY";
      return;
    }

    yearSlider.value = year + 1;

    updateYear();

  }, 150);
});


/* =========================================
   15. BUTTON EVENT
========================================= */

generateFutureButton.addEventListener(
  "click",
  generateFutureImage
);


/* =========================================
   16. INITIALIZE
========================================= */

updateYear();

viewer.camera.flyTo({
  destination: Cesium.Cartesian3.fromDegrees(
    10,
    25,
    20000000
  ),
  duration: 2,
  complete: detectCameraLocation
});

viewer.camera.moveEnd.addEventListener(
  detectCameraLocation
);
