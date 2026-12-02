// Mendwell owner admin: upcoming appointments, and block or unblock slots for the next 10 days.
import { escapeHtml as h, mountAdmin, mountDemand } from "./admin-core.js";

export function renderSlots(schedule, date) {
  const booked = new Set(schedule.appointments.map((a) => a.slotAt));
  const blocked = new Set(schedule.blocked);
  return `<div class="slot-grid">${schedule.times.map((time) => {
    const at = `${date}T${time}:00`;
    if (booked.has(at)) return `<div class="slot booked" data-time="${h(time)}"><strong>${h(time)} IST</strong><span>Booked</span></div>`;
    const isBlocked = blocked.has(at);
    return `<div class="slot${isBlocked ? " blocked" : ""}" data-time="${h(time)}"><strong>${h(time)} IST</strong><span>${isBlocked ? "Blocked" : "Open"}</span><button type="button" data-toggle="${isBlocked ? "unblock" : "block"}" data-time="${h(time)}">${isBlocked ? "Unblock" : "Block"}</button></div>`;
  }).join("")}</div>`;
}

export function renderSchedule(schedule, date, message = "") {
  const options = schedule.dates.map((d) => `<option value="${h(d)}"${d === date ? " selected" : ""}>${h(d)}</option>`).join("");
  const list = schedule.appointments.map((a) => `<tr><td>${h(a.slotAt.replace("T", " ").slice(0, 16))} IST</td><td>${h(a.reference)}</td><td>${h(a.serviceId)}</td><td>${h(a.deviceId)}</td></tr>`).join("");
  return `<section class="panel"><h2>Slots</h2><label for="slot-date">Date</label> <select id="slot-date">${options}</select>
      <p class="admin-msg" role="status">${h(message)}</p>${renderSlots(schedule, date)}</section>
    <section class="panel"><h2>Upcoming appointments</h2><table class="admin-table"><thead><tr><th>Slot</th><th>Reference</th><th>Service</th><th>Device</th></tr></thead><tbody>${list || '<tr><td colspan="4">None yet.</td></tr>'}</tbody></table></section>`;
}

async function render(api, root, date, message = "") {
  const schedule = await api("schedule");
  if (schedule.status === 401) return false;
  if (!schedule.ok) { root.innerHTML = `<p class="admin-msg">${h(schedule.reason || "Could not load the schedule.")}</p>`; return true; }
  const day = schedule.dates.includes(date) ? date : schedule.dates[0];
  root.innerHTML = renderSchedule(schedule, day, message);
  void mountDemand(api, root);
  root.querySelector("#slot-date").onchange = (e) => render(api, root, e.target.value);
  root.onclick = async (event) => {
    const button = event.target.closest("[data-toggle]");
    if (!button) return;
    button.disabled = true;
    const r = await api("slots", { method: "POST", body: { date: day, time: button.dataset.time, blocked: button.dataset.toggle === "block" } });
    if (r.status === 401) return render(api, root, day);
    render(api, root, day, r.ok ? (r.blocked ? "Slot blocked." : "Slot unblocked.") : r.reason || "Change failed.");
  };
  return true;
}

if (typeof document !== "undefined") mountAdmin({ title: "Mendwell schedule admin", render: (api, root) => render(api, root) });
