/** @format */

let currentAttackId = null;
let eventSource = null;

document
  .getElementById("attackForm")
  .addEventListener("submit", async function (e) {
    e.preventDefault();
    const targets = document.getElementById("targets").value;
    const threads = document.getElementById("threads").value;
    const rounds = document.getElementById("rounds").value;
    const delay = document.getElementById("delay").value;

    const response = await fetch("/api/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targets, threads, rounds, delay }),
    });
    const data = await response.json();
    if (data.attack_id) {
      currentAttackId = data.attack_id;
      startStreaming(currentAttackId);
      document.getElementById("statusCard").style.display = "block";
      document.getElementById("attackId").innerText = currentAttackId;
    } else {
      alert(data.error || "Failed to start attack");
    }
  });

document
  .getElementById("continueBtn")
  .addEventListener("click", async function () {
    const response = await fetch("/api/continue");
    if (response.ok) {
      const config = await response.json();
      document.getElementById("targets").value = config.targets || "";
      document.getElementById("threads").value = config.threads || 5;
      document.getElementById("rounds").value = config.rounds || 10;
      document.getElementById("delay").value = config.delay || 1.0;
      alert("Previous session loaded successfully.");
    } else {
      alert("No saved session found.");
    }
  });

document.getElementById("stopBtn").addEventListener("click", async function () {
  if (currentAttackId) {
    await fetch(`/api/stop/${currentAttackId}`, { method: "POST" });
    if (eventSource) eventSource.close();
    document.getElementById("statusText").innerText = "STOPPED";
    document.getElementById("statusText").className = "badge bg-danger";
  }
});

function startStreaming(attackId) {
  if (eventSource) eventSource.close();
  eventSource = new EventSource(`/api/stream/${attackId}`);

  eventSource.onmessage = function (event) {
    const data = JSON.parse(event.data);
    updateUI(data);
    if (data.status === "completed" || data.status === "stopped") {
      eventSource.close();
    }
  };

  eventSource.onerror = function () {
    eventSource.close();
  };
}

function updateUI(data) {
  const progress = data.progress || {};
  const total = progress.total || 1;
  const sent = (progress.success || 0) + (progress.failed || 0);
  const percent = Math.min(100, Math.round((sent / total) * 100));

  document.getElementById("progressBar").style.width = percent + "%";
  document.getElementById("progressBar").innerText = percent + "%";
  document.getElementById("currentRound").innerText = progress.round || 0;
  document.getElementById("successCount").innerText = progress.success || 0;
  document.getElementById("failedCount").innerText = progress.failed || 0;
  document.getElementById("totalSent").innerText = sent;

  if (data.status === "completed") {
    document.getElementById("statusText").innerText = "COMPLETED";
    document.getElementById("statusText").className = "badge bg-success";
  } else if (data.status === "running") {
    document.getElementById("statusText").innerText = "RUNNING";
    document.getElementById("statusText").className =
      "badge bg-warning text-dark";
  } else if (data.status === "stopped") {
    document.getElementById("statusText").innerText = "STOPPED";
    document.getElementById("statusText").className = "badge bg-danger";
  }
}
