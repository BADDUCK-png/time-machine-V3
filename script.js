
/* =========================================
   1. CESIUM SETUP
========================================= */

// Put your NEW Cesium token here.
Cesium.Ion.defaultAccessToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJub25jZSI6Il9URTg4enQ2NDhJb2t4bkwiLCJqdGkiOiI5MGM4NWY0MS0zMTAwLTQzYjEtYTIwOS0wNjRmMWZlMDQ4ZWMiLCJpZCI6NTY2MTIwLCJzdWIiOiJkdWNrX2ZpdmVtIiwiaXNzIjoiaHR0cHM6Ly9hcGkuY2VzaXVtLmNvbSIsImF1ZCI6IlByb2plY3QgRnV0dXJlIEdsb2JlIFYyIiwiaWF0IjoxNzk2OTAwNjUxfQ.Nh0OSOqmI3JhRy0sV5ymtqSrZH9LpF3uiXIn_81qLFQ";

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

viewer.camera.flyTo({
  destination: Cesium.Cartesian3.fromDegrees(
    10, 25, 20000000
  ),
  duration: 2,
  complete: detectCameraLocation
});


/* =========================================
   2. HTML ELEMENTS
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
   3. BACKEND SETTINGS
========================================= */

const BACKEND_URL =
  "https://time-machine-backend.jeghadderskole1234.workers.dev";

const FUTURE_START_YEAR = 2027;
const CLOSE_UP_HEIGHT = 1500000;

let futureImageLayer = null;
let lastCameraView = null;
let imageRequestNumber = 0;


/* =========================================
   4. YEAR INFORMATION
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
        "Historical overview only. This is not automatically " +
        "a historical satellite image."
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
        "Present-day mode. Imagery comes from the configured Cesium services."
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
   5. STATUS AND IMAGE HELPERS
========================================= */

function setImageryStatus(message) {
  if (imageryStatusText) {
    imageryStatusText.textContent = message;
  }
}

function setLoading(isLoading) {
  if (futureLoading) {
    futureLoading.hidden = !isLoading;
  }

  if (generateFutureButton) {
    generateFutureButton.disabled = isLoading;
    generateFutureButton.textContent = isLoading
      ? "GENERATING..."
      : "GENERATE FUTURE VIEW";
  }
}

function removeFutureImage() {

  imageRequestNumber++;

  if (futureImageLayer) {
    viewer.imageryLayers.remove(futureImageLayer);
    futureImageLayer = null;
  }

  setLoading(false);
}


/* =========================================
   6. IMAGE COVERAGE
========================================= */

function calculateImageRectangle(latitude, longitude, height) {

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

  const west = Math.max(-180, longitude - halfLongitude);
  const east = Math.min(180, longitude + halfLongitude);

  const south = Math.max(-85, latitude - halfLatitude);
  const north = Math.min(85, latitude + halfLatitude);

  return Cesium.Rectangle.fromDegrees(
    west, south, east, north
  );
}


/* =========================================
   7. DETECT THE CENTRE OF THE GLOBE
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
    if (locationStatus) {
      locationStatus.textContent =
        "Point the camera towards the Earth.";
    }

    lastCameraView = null;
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

  if (locationStatus) {
    locationStatus.textContent =
      "Location: " +
      latitude.toFixed(3) + "°, " +
      longitude.toFixed(3) + "°" +
      " | Altitude: " +
      (height / 1000).toFixed(1) + " km";
  }
}

viewer.camera.moveEnd.addEventListener(
  detectCameraLocation
);


/* =========================================
   8. GENERATE OR RETRIEVE FUTURE IMAGE
========================================= */

async function generateFutureImage() {

  const selectedYear = Number(yearSlider.value);

  if (selectedYear < FUTURE_START_YEAR) {
    setImageryStatus(
      "SELECT A YEAR AFTER 2026"
    );
    return;
  }

  if (!lastCameraView) {
    detectCameraLocation();
  }

  if (!lastCameraView) {
    setImageryStatus(
      "MOVE THE GLOBE TO A LOCATION FIRST"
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
        "Backend error: " + response.status
      );
    }

    const data = await response.json();

    if (!data.success || !data.imageUrl) {
      throw new Error(
        data.error || "The backend did not return an image."
      );
    }

    if (requestNumber !== imageRequestNumber) {
      return;
    }

    setImageryStatus(
      data.cached
        ? "SAVED IMAGE FOUND · LOADING..."
        : "NEW AI IMAGE CREATED · LOADING..."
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
      (data.cached ? "CACHED IMAGE" : "NEW AI IMAGE") +
      " · " + selectedYear
    );

  } catch (error) {

    console.error("Future image error:", error);

    if (requestNumber === imageRequestNumber) {
      setImageryStatus(
        "IMAGE ERROR · CHECK CONSOLE"
      );
    }

  } finally {

    if (requestNumber === imageRequestNumber) {
      setLoading(false);
    }
  }
}


/* =========================================
   9. UPDATE THE SELECTED YEAR
========================================= */

function updateYear() {

  const year = Number(yearSlider.value);

  yearDisplay.textContent = year;

  const information = getYearInformation(year);

  eraLabel.textContent = information.era;
  infoTitle.textContent = information.title;
  infoDescription.textContent = information.description;
  disclaimer.textContent = information.note;

  // Remove the previous image when the year changes.
  removeFutureImage();

  if (year <= 2026) {

    setImageryStatus(
      year < 2000
        ? "HISTORICAL MODE · DATA NOT YET CONNECTED"
        : "PRESENT-DAY IMAGERY"
    );

  } else {

    setImageryStatus(
      "READY · CLICK GENERATE FUTURE VIEW"
    );
  }
}


/* =========================================
   10. TIMELINE CONTROLS
========================================= */

yearSlider.addEventListener("input", updateYear);

backButton.addEventListener("click", function () {

  yearSlider.value = Math.max(
    1900,
    Number(yearSlider.value) - 10
  );

  updateYear();
});

forwardButton.addEventListener("click", function () {

  yearSlider.value = Math.min(
    2100,
    Number(yearSlider.value) + 10
  );

  updateYear();
});


/* =========================================
   11. PLAY AND PAUSE
========================================= */

let playInterval = null;

playButton.addEventListener("click", function () {

  if (playInterval !== null) {

    clearInterval(playInterval);
    playInterval = null;

    playButton.textContent = "▶ PLAY";
    return;
  }

  playButton.textContent = "Ⅱ PAUSE";

  playInterval = setInterval(function () {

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
   12. GENERATE BUTTON
========================================= */

generateFutureButton.addEventListener(
  "click",
  generateFutureImage
);


/* =========================================
   13. INITIALIZE WEBSITE
========================================= */

updateYear();
detectCameraLocation();
