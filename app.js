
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

// Calculate distance between two coordinates in miles
function calculateDistance(lat1, lon1, lat2, lon2) {
  const earthRadius = 3958.8;

  const toRadians = degrees => degrees * Math.PI / 180;

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
    Math.cos(toRadians(lat2)) *
    Math.sin(dLon / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return earthRadius * c;
}

findButton.addEventListener("click", () => {
  const candy = candyInput.value.trim();

  if (!candy) {
    status.textContent = "Please enter a candy first!";
    return;
  }

  navigator.geolocation.getCurrentPosition(
    position => {
      const lat = position.coords.latitude;
      const lon = position.coords.longitude;

      map.setView([lat, lon], 14);

      if (userMarker) map.removeLayer(userMarker);

      userMarker = L.marker([lat, lon])
        .addTo(map)
        .bindPopup("Your location");

      findNearbyStores(lat, lon, candy);
    },
    () => {
      status.textContent =
        "Please allow location access to find nearby shops.";
    }
  );
});

async function findNearbyStores(lat, lon, candy) {
  status.textContent = `Finding shops for ${candy}...`;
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

    if (!response.ok) throw new Error("Search failed");

    const data = await response.json();

    shopList.replaceChildren();

    const shops = data.elements
      .map(shop => {
        const shopLat = shop.lat ?? shop.center?.lat;
        const shopLon = shop.lon ?? shop.center?.lon;

        if (shopLat == null || shopLon == null) return null;

        const distance = calculateDistance(
          lat, lon, shopLat, shopLon
        );

        return {
          name: shop.tags?.name || "Unnamed shop",
          type: shop.tags?.shop || "Store",
          website: shop.tags?.website || shop.tags?.["contact:website"] || "",
          lat: shopLat,
          lon: shopLon,
          distance
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.distance - b.distance);

    if (shops.length === 0) {
      status.textContent = "No nearby shops found.";
      shopList.textContent = "Try searching again later.";
      return;
    }

    shops.forEach(shop => {
      const marker = L.marker([shop.lat, shop.lon]).addTo(map);

      const popup = document.createElement("div");
      const heading = document.createElement("strong");
      heading.textContent = shop.name;

      const distanceText = document.createElement("p");
      distanceText.textContent =
        `${shop.distance.toFixed(2)} miles away`;

      popup.append(heading, distanceText);
      marker.bindPopup(popup);

      storeMarkers.push(marker);

      const card = document.createElement("div");
      card.className = "shop-card";

      const title = document.createElement("h3");
      title.textContent = shop.name;

      const distance = document.createElement("p");
      distance.textContent =
        `${shop.distance.toFixed(2)} miles away`;

      const type = document.createElement("p");
      type.textContent = `Shop type: ${shop.type}`;

      const googleMaps = document.createElement("a");
      googleMaps.href =
        `https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lon}`;
      googleMaps.textContent = "Open in Google Maps";
      googleMaps.target = "_blank";
      googleMaps.rel = "noopener noreferrer";

      card.append(title, distance, type, googleMaps);

      if (shop.website) {
        const website = document.createElement("p");
        const websiteLink = document.createElement("a");

        websiteLink.href = shop.website.startsWith("http")
          ? shop.website
          : `https://${shop.website}`;

        websiteLink.textContent = "Visit shop website";
        websiteLink.target = "_blank";
        websiteLink.rel = "noopener noreferrer";

        website.appendChild(websiteLink);
        card.appendChild(website);
      }

      shopList.appendChild(card);
    });

    status.textContent = `Found ${shops.length} possible shops!`;

  } catch (error) {
    console.error(error);
    status.textContent = "Couldn't load shops. Please try again.";
    shopList.textContent = "Search failed.";
  }
}
