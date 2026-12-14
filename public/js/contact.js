const form = document.getElementById("contact-form");
const statusEl = document.getElementById("form-status");

// Request a signed timestamp from the server
async function getFormTimestamp() {
  try {
    const response = await fetch("/contact/timestamp", {
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error("Unable to initialize contact form.");
    }

    return await response.json();
  } catch (error) {
    console.error("Contact form initialization failed:", error);
    return null;
  }
}

// Request the timestamp when the form loads
let formTimestamp = getFormTimestamp();
form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  statusEl.textContent = "";
  statusEl.className = "form-status";

  const data = Object.fromEntries(new FormData(form));

  try {
    // Retrieve the signed timestamp
    let timestampData = await formTimestamp;

    // Retry if initialization failed
    if (!timestampData) {
      formTimestamp = getFormTimestamp();
      timestampData = await formTimestamp;

      if (!timestampData) {
        throw new Error("Unable to initialize contact form. Please try again.");
      }

      // Allow the new timestamp to satisfy the timing check
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }

    const { timestamp, signature } = timestampData;
    // Include both values in the submitted data
    data.formLoadedAt = timestamp;
    data.formSignature = signature;

    const response = await fetch("/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const result = await response.json();

    if (!result.ok) {
      throw new Error(result.error || "Something went wrong.");
    }

    form.reset();

    // Reset the timestamp for the next submission
    formTimestamp = getFormTimestamp();

    statusEl.textContent = "Thanks, we'll be in touch within one business day.";
    statusEl.classList.add("form-status--success");
  } catch (error) {
    statusEl.textContent =
      error.message ||
      "Something went wrong. Please email hello@calicomedia.co instead.";
    statusEl.classList.add("form-status--error");
  } finally {
    button.disabled = false;
  }
});
