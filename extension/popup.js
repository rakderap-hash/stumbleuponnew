const GO = "https://rakderap-hash.github.io/stumbleuponnew/?go";

document.getElementById("go").href = GO;

document.getElementById("go").addEventListener("click", (event) => {
  // a popup does not always get a tab to navigate, so route through the API
  event.preventDefault();
  if (typeof chrome !== "undefined" && chrome.tabs) {
    chrome.tabs.update({ url: GO });
  } else {
    location.href = GO;
  }
});
