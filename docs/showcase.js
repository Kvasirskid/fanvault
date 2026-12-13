const screens = Array.from(document.querySelectorAll(".choices button"));
const image = document.querySelector("#screen");
const caption = document.querySelector("figcaption");
let current = 0;

function showScreen(index) {
  current = (index + screens.length) % screens.length;
  const choice = screens[current];
  screens.forEach((button) =>
    button.setAttribute("aria-pressed", String(button === choice)),
  );
  image.src = "assets/" + choice.dataset.image + ".png";
  image.alt = choice.dataset.alt;
  caption.textContent =
    choice.querySelector("b").textContent +
    " / 04 · " +
    choice.querySelector("span").firstChild.textContent;
}
screens.forEach((button, index) => {
  button.addEventListener("click", () => showScreen(index));
});
document
  .querySelector("#prev")
  .addEventListener("click", () => showScreen(current - 1));
document
  .querySelector("#next")
  .addEventListener("click", () => showScreen(current + 1));

const copy = document.querySelector("#copy");
const commands = document.querySelector("pre code");
copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(commands.textContent);
    copy.textContent = "Copied!";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(commands);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    copy.textContent = "Selected · copy manually";
  }
  setTimeout(() => {
    copy.textContent = "Copy commands";
  }, 2800);
});

// A project site at owner.github.io/project/ also works after a fork or rename.
const owner = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i)?.[1];
if (owner) {
  const part = location.pathname.split("/")[1];
  const repo = !part || part === "index.html" ? location.hostname : part;
  document.querySelectorAll("[data-repo]").forEach((link) => {
    link.href =
      "https://github.com/" +
      owner +
      "/" +
      encodeURIComponent(repo) +
      link.dataset.repo;
  });
  document.querySelector(".source span").textContent = "View on GitHub";
}
