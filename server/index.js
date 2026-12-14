const path = require("path");
const crypto = require("crypto");
const express = require("express");
const { sendToSupport } = require("./support");

const app = express();
const PORT = process.env.PORT || 3000;

// Secret key for signing contact form timestamps
const FORM_SECRET =
  process.env.FORM_SECRET || crypto.randomBytes(32).toString("hex");
// Generate a secure signature for a form timestamp
function signTimestamp(timestamp) {
  return crypto
    .createHmac("sha256", FORM_SECRET)
    .update(String(timestamp))
    .digest("hex");
}
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(
  express.static(path.join(__dirname, "..", "public"), {
    extensions: ["html"],
  }),
);
// Issue a signed timestamp when the contact form loads
app.get("/contact/timestamp", (req, res) => {
  const timestamp = Date.now();

  res.set("Cache-Control", "no-store");

  res.json({
    timestamp,
    signature: signTimestamp(timestamp),
  });
});
app.post("/contact", (req, res) => {
  // Silently discard submissions with a filled honeypot
  if (req.body.website) {
    return res.json({ ok: true });
  }

  // Validate the form submission timing
  const formLoadedAt = req.body.formLoadedAt;
  const formSignature = req.body.formSignature;

  if (
    !Number.isSafeInteger(formLoadedAt) ||
    formLoadedAt <= 0 ||
    typeof formSignature !== "string" ||
    !/^[a-f0-9]{64}$/.test(formSignature)
  ) {
    return res.json({ ok: true });
  }

  // Verify that the timestamp has not been altered
  const expectedSignature = signTimestamp(formLoadedAt);

  if (
    !crypto.timingSafeEqual(
      Buffer.from(formSignature, "hex"),
      Buffer.from(expectedSignature, "hex"),
    )
  ) {
    return res.json({ ok: true });
  }

  // Silently discard submissions made under 3 seconds
  const elapsedTime = Date.now() - formLoadedAt;

  if (elapsedTime < 3000) {
    return res.json({ ok: true });
  }

  const name = (req.body.name || "").trim();
  const email = (req.body.email || "").trim();
  const message = (req.body.message || "").trim();

  if (!name || !email || !message) {
    return res.status(400).json({
      ok: false,
      error: "Please fill in your name, email and message.",
    });
  }

  sendToSupport({ name, email, message });
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Calico Media site running at http://localhost:${PORT}`);
});
