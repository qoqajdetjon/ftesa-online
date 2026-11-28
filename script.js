// Ora e saktë sipas ftesës: 8 Janar 2027, 19:00 (Kosovë, UTC+1)
const TARGET = new Date("2027-01-08T19:00:00+01:00").getTime();

function updateCountdown() {
  const diff = Math.max(TARGET - Date.now(), 0);
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);

  document.getElementById("days").textContent = days;
  document.getElementById("hours").textContent = String(hours).padStart(2, "0");
  document.getElementById("minutes").textContent = String(minutes).padStart(2, "0");
  document.getElementById("seconds").textContent = String(seconds).padStart(2, "0");
}

const intro = document.getElementById("intro");
const wrap = document.getElementById("envelope-wrap");
const envelope = document.getElementById("envelope");
const openBtn = document.getElementById("open-btn");
const site = document.getElementById("site");
const sparkles = document.getElementById("sparkles");

// Emrat ndahen në shkronja që të animohen një nga një
const names = document.getElementById("names");
const nameText = names.textContent;
names.textContent = "";
[...nameText].forEach((ch, i) => {
  const span = document.createElement("span");
  span.textContent = ch === " " ? "\u00A0" : ch;
  span.className = ch === " " ? "space" : "char";
  span.style.setProperty("--i", i);
  names.appendChild(span);
});

// Pluhur ari që lëviz gjatë gjithë hyrjes
for (let i = 0; i < 40; i++) {
  const dust = document.createElement("span");
  dust.className = "sparkle dust";
  dust.style.setProperty("--x0", `${Math.random() * 100}vw`);
  dust.style.setProperty("--x1", `${Math.random() * 100 - 20}vw`);
  dust.style.animationDelay = `${Math.random() * 9}s`;
  sparkles.appendChild(dust);
}

// Efekt 3D me lëvizjen e miut
intro.addEventListener("pointermove", (event) => {
  const x = event.clientX / window.innerWidth - 0.5;
  const y = event.clientY / window.innerHeight - 0.5;
  wrap.style.setProperty("--ry", `${x * 25}deg`);
  wrap.style.setProperty("--rx", `${-y * 20}deg`);
});

function burst() {
  const count = 60;
  for (let i = 0; i < count; i++) {
    const spark = document.createElement("span");
    spark.className = "sparkle";
    const angle = (Math.PI * 2 * i) / count;
    const distance = 120 + Math.random() * 260;
    spark.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
    spark.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
    spark.style.animationDelay = `${Math.random() * 0.2}s`;
    sparkles.appendChild(spark);
    setTimeout(() => spark.remove(), 2000);
  }
}

function openInvitation() {
  if (envelope.classList.contains("is-open")) return;
  openBtn.disabled = true;
  document.body.classList.add("is-locked");
  wrap.classList.add("is-opening");
  wrap.style.setProperty("--rx", "0deg");
  wrap.style.setProperty("--ry", "0deg");

  // 1) dridhja e zarfit
  envelope.classList.add("is-shaking");

  // 2) kapaku hapet dhe letra del jashtë
  setTimeout(() => {
    envelope.classList.remove("is-shaking");
    envelope.classList.add("is-open");
  }, 600);

  // 3) shpërthimi i shkëlqimit
  setTimeout(burst, 1800);

  // 4) hyrja zmadhohet dhe zhduket, shfaqet faqja
  setTimeout(() => {
    intro.classList.add("is-leaving");
  }, 2800);

  setTimeout(() => {
    intro.classList.add("is-open");
    site.classList.add("is-visible");
    document.body.classList.remove("is-locked");
    revealOnScroll();
  }, 3800);
}

envelope.addEventListener("click", openInvitation);
openBtn.addEventListener("click", openInvitation);

const revealElements = document.querySelectorAll(".reveal");
const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.15 }
);

function revealOnScroll() {
  revealElements.forEach((el) => observer.observe(el));
}

updateCountdown();
setInterval(updateCountdown, 1000);

const form = document.getElementById("rsvp-form");
const status = document.getElementById("form-status");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = form.querySelector("button[type='submit']");
  const data = Object.fromEntries(new FormData(form).entries());

  submitButton.disabled = true;
  status.textContent = "Duke dërguar...";

  try {
    const res = await fetch("/api/rsvp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "Gabim gjatë dërgimit.");

    form.reset();
    status.textContent = "Faleminderit! Konfirmimi u regjistrua.";
  } catch (err) {
    status.textContent = err instanceof TypeError
      ? "Nuk u lidh me serverin. Provoni përsëri."
      : err.message;
  } finally {
    submitButton.disabled = false;
  }
});
