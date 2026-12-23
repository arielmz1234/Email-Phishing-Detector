// The Copy buttons of the Gmail add-on. The code gets this website's address, so there's nothing to set up.
export function setUpCopyButtons() {
  for (const button of document.querySelectorAll("[data-copy]")) {
    button.addEventListener("click", async () => {
      try {
        const response = await fetch(`gmail-addon/${button.dataset.copy}`);
        if (!response.ok) throw new Error("The file did not load");
        const code = await response.text();
        await navigator.clipboard.writeText(
          code
            .replace('SERVER_URL = ""', `SERVER_URL = "${location.origin}"`)
            .replace("https://website.example/", `${location.origin}/`) // the links Google lets the add-on open
        );
        button.textContent = "Copied";
      } catch {
        button.textContent = "Try again";
      }
      setTimeout(() => (button.textContent = "Copy"), 2000);
    });
  }
}
