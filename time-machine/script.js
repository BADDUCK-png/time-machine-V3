
/* =========================================
   1. CESIUM SETUP
========================================= */

// IMPORTANT: Put your NEW Cesium token here.
// Do not use the token you previously shared.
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

// Camera controls
const cameraController =
  viewer.scene.screenSpaceCameraController;

cameraController.enableZoom = true;
cameraController.enableRotate = true;
cameraController.enableTilt = true;
cameraController.enableLook = true;

// Globe appearance
viewer.scene.globe.enableLighting = true;

// Initial camera position
viewer.camera.flyTo({
  destination: Cesium.Cartesian3.fromDegrees(
    10,
    25,
    20000000
  ),
  duration: 2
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


/* =========================================
   3. YEAR INFORMATION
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
        "Climate, technology, energy and urban development could " +
        "reshape how people live.",
      note:
        "Illustrative future scenario. Not an actual photograph or prediction."
    };
  }

  return {
    era: "DISTANT FUTURE",
    title: "A possible Earth",
    description:
      "Imagine a planet with different cities, new technologies " +
      "and changing environments. The future depends on decisions " +
      "made by people today.",
    note:
      "Illustrative future scenario. Not an actual photograph or prediction."
  };
}


/* =========================================
   4. FUTURE IMAGE SETTINGS
========================================= */

// Upload your demonstration image to:
// assets/future-demo.jpg

const FUTURE_IMAGE_URL = "assets/future-demo.jpg.png";

const FUTURE_START_YEAR = 2027;
const CLOSE_UP_HEIGHT = 1500000;

let futureImageLayer = null;
let lastCameraView = null;
let imageRequestNumber = 0;


/* =========================================
   5. IMAGE AND STATUS HELPERS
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
}

function removeFutureImage() {

  // Invalidate any image request still loading.
  imageRequestNumber++;

  if (futureImageLayer) {
    viewer.imageryLayers.remove(futureImageLayer);
    futureImageLayer = null;
  }

  setLoading(false);
}

function calculateImageRectangle(latitude, longitude, height) {

  // Approximate image coverage based on camera altitude.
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

  const west = longitude - halfLongitude;
  const east = longitude + halfLongitude;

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
   6. DISPLAY FUTURE IMAGE ON THE EARTH
========================================= */

async function showFutureImage(view) {

  const selectedYear = Number(yearSlider.value);

  // Only use future imagery after 2026.
  if (selectedYear < FUTURE_START_YEAR) {
    removeFutureImage();
    setImageryStatus("PRESENT-DAY IMAGERY");
    return;
  }

  // Only show imagery when zoomed in.
  if (view.height >= CLOSE_UP_HEIGHT) {
    removeFutureImage();
    setImageryStatus("ZOOM IN FOR FUTURE IMAGERY");
    return;
  }

  // Remove the previous image.
  removeFutureImage();

  // Give this request a unique number.
  const requestNumber = imageRequestNumber;

  const rectangle = calculateImageRectangle(
    view.latitude,
    view.longitude,
    view.height
  );

  setLoading(true);
  setImageryStatus("LOADING FUTURE SCENARIO");

  try {

    // Load the demonstration image.
    const provider =
      await Cesium.SingleTileImageryProvider.fromUrl(
        FUTURE_IMAGE_URL,
        {
          rectangle: rectangle
        }
      );

    // Don't display an outdated image if the user
    // has moved or changed the selected year.
    if (requestNumber !== imageRequestNumber) {
      return;
    }

    if (Number(yearSlider.value) < FUTURE_START_YEAR) {
      return;
    }

    futureImageLayer =
      viewer.imageryLayers.addImageryProvider(provider);

    futureImageLayer.alpha = 0.9;

    setImageryStatus(
      "DEMO FUTURE SCENARIO · " + selectedYear
    );

  } catch (error) {

    console.error("Future imagery error:", error);

    if (requestNumber === imageRequestNumber) {
      setImageryStatus("FUTURE IMAGE UNAVAILABLE");
      console.log(
        "Check that assets/future-demo.jpg exists."
      );
    }

  } finally {

    if (requestNumber === imageRequestNumber) {
      setLoading(false);
    }

  }
}


/* =========================================
   7. DETECT LOCATION AND ZOOM
========================================= */

function detectCameraLocation() {

  const canvas = viewer.scene.canvas;

  const screenCenter = new Cesium.Cartesian2(
    canvas.clientWidth / 2,
    canvas.clientHeight / 2
  );

  // Find the Earth beneath the middle of the screen.
  const ray = viewer.camera.getPickRay(screenCenter);

  let worldPosition = ray
    ? viewer.scene.globe.pick(ray, viewer.scene)
    : undefined;

  // Fallback to the ellipsoid if terrain picking fails.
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

  // Save the current camera view.
  lastCameraView = {
    latitude: latitude,
    longitude: longitude,
    height: height
  };

  // Update location display.
  if (locationStatus) {

    locationStatus.textContent =
      "Location: " +
      latitude.toFixed(3) + "°, " +
      longitude.toFixed(3) + "°" +
      " | Altitude: " +
      (height / 1000).toFixed(1) + " km";

    if (height < CLOSE_UP_HEIGHT) {
      locationStatus.textContent += " | CLOSE-UP MODE";
    }
  }

  // Load or remove future imagery.
  showFutureImage(lastCameraView);
}

// Detect when the camera stops moving.
viewer.camera.moveEnd.addEventListener(
  detectCameraLocation
);


/* =========================================
   8. UPDATE THE SELECTED YEAR
========================================= */

function updateYear() {

  const year = Number(yearSlider.value);

  yearDisplay.textContent = year;

  const information = getYearInformation(year);

  eraLabel.textContent = information.era;
  infoTitle.textContent = information.title;
  infoDescription.textContent = information.description;
  disclaimer.textContent = information.note;

  if (year <= 2026) {

    removeFutureImage();
    setImageryStatus(
      year < 2000
        ? "HISTORICAL MODE · DATA NOT YET CONNECTED"
        : "PRESENT-DAY IMAGERY"
    );

  } else {

    setImageryStatus("FUTURE SCENARIO");

    // If the camera is already zoomed in,
    // load the future image immediately.
    if (lastCameraView) {
      showFutureImage(lastCameraView);
    }
  }
}


/* =========================================
   9. TIMELINE CONTROLS
========================================= */

// Drag the slider.
yearSlider.addEventListener("input", updateYear);


// Go backwards ten years.
backButton.addEventListener("click", function () {

  yearSlider.value = Math.max(
    1900,
    Number(yearSlider.value) - 10
  );

  updateYear();
});


// Go forwards ten years.
forwardButton.addEventListener("click", function () {

  yearSlider.value = Math.min(
    2100,
    Number(yearSlider.value) + 10
  );

  updateYear();
});


/* =========================================
   10. AUTOMATIC TIME TRAVEL
========================================= */

let playInterval = null;

playButton.addEventListener("click", function () {

  // Stop playback if it is already running.
  if (playInterval !== null) {

    clearInterval(playInterval);
    playInterval = null;

    playButton.textContent = "▶ PLAY";

    return;
  }

  // Start playback.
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
   11. INITIALIZE WEBSITE
========================================= */

updateYear();
