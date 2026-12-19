
const map = L.map("map").setView([40.7128, -74.0060], 13);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

const candyInput = document.getElementById("candyInput");
const findButton = document.getElementById("findButton");
const status = document.getElementById("status");
const shopList = document.getElementById("shopList");

let storeMarkers = [];
let userMarker = null;

findButton.addEventListener("click", () => {
  const candy = candyInput.value.trim();

  if (!candy) {
    status.textContent = "Please enter a candy first!";
    return;
  }

  if (!navigator.geolocation) {
    status.textContent = "Location is not supported by this browser.";
    return;
  }

  status.textContent = "Getting your location...";

  navigator.geolocation.getCurrentPosition(
    position => {
      const lat = position.coords.latitude;
      const lon = position.coords.longitude;

      map.setView([lat, lon], 14);

      if (userMarker) {
        map.removeLayer(userMarker);
      }

      userMarker = L.marker([lat, lon])
        .addTo(map)
        .bindPopup("Your location")
        .openPopup();

      findNearbyStores(lat, lon, candy);
    },
    () => {
      status.textContent =
        "We couldn't access your location. Please allow location access and try again.";
    }
  );
});

async function findNearbyStores(lat, lon, candy) {
  status.textContent = `Looking for shops near you for ${candy}...`;
  shopList.textContent = "Searching...";

  storeMarkers.forEach(marker => map.removeLayer(marker));
  storeMarkers = [];

  const query = `
    [out:json][timeout:25];
    (
      node["shop"~"^(confectionery|supermarket|convenience|chocolate)$"]
        (around:5000,${lat},${lon});
      way["shop"~"^(confectionery|supermarket|convenience|chocolate)$"]
        (around:5000,${lat},${lon});
      relation["shop"~"^(confectionery|supermarket|convenience|chocolate)$"]
        (around:5000,${lat},${lon});
    );
    out center tags;
  `;

  try {
    const response = await fetch(
      "https://overpass-api.de/api/interpreter",
      {
        method: "POST",
        body: query
      }
    );

    if (!response.ok) {
      throw new Error("Map search failed");
    }

    const data = await response.json();

    shopList.replaceChildren();

    if (data.elements.length === 0) {
      status.textContent = "No nearby shops found. Try again later.";
      shopList.textContent = "No shops found.";
      return;
    }

    let count = 0;

    data.elements.forEach(shop => {
      const shopLat = shop.lat ?? shop.center?.lat;
      const shopLon = shop.lon ?? shop.center?.lon;

      if (shopLat == null || shopLon == null) return;

      const name = shop.tags?.name || "Unnamed shop";
      const type = shop.tags?.shop || "Store";

      const marker = L.marker([shopLat, shopLon]).addTo(map);

      const popup = document.createElement("div");
      const heading = document.createElement("strong");
      heading.textContent = name;

      const description = document.createElement("p");
      description.textContent = `Shop type: ${type}`;

      popup.append(heading, description);
      marker.bindPopup(popup);

      storeMarkers.push(marker);
      count++;

      const card = document.createElement("div");
      card.className = "shop-card";

      const title = document.createElement("h3");
      title.textContent = name;

      const shopType = document.createElement("p");
      shopType.textContent = `Type: ${type}`;

      const mapLink = document.createElement("a");
      mapLink.href =
        `https://www.openstreetmap.org/?mlat=${shopLat}&mlon=${shopLon}#map=18/${shopLat}/${shopLon}`;
      mapLink.textContent = "View shop on map";
      mapLink.target = "_blank";
      mapLink.rel = "noopener noreferrer";

      card.append(title, shopType, mapLink);
      shopList.appendChild(card);
    });

    status.textContent =
      `Found ${count} possible shops near you for ${candy}!`;

    if (count === 0) {
      shopList.textContent = "No mappable shops found.";
    }

  } catch (error) {
    console.error(error);
    status.textContent =
      "Couldn't load shops. Please try again in a moment.";
    shopList.textContent = "Search failed.";
  }
}
