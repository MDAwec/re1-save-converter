"use strict";

const byId = (id) => document.getElementById(id);
const fileInput = byId("file");
const drop = byId("drop");
const status = byId("status");
const options = byId("options");
const edition = byId("edition");
const slots = byId("saves");
const downloadAll = byId("download-all");
const directionRadios = [...document.querySelectorAll('input[name="direction"]')];

let detected = null;
let selection = 0;
let conversionDate;

function report(message, error = false) {
  status.textContent = message;
  status.classList.toggle("error", error);
}

function download(result, type = "application/octet-stream") {
  const blob = new Blob([result.bytes], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = result.filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function render() {
  const direction = directionRadios.find((radio) => radio.checked).value;
  options.hidden = !detected;
  byId("ps-options").hidden = direction !== "pc";
  slots.replaceChildren();
  downloadAll.hidden = true;
  downloadAll.onclick = null;
  if (!detected) return;
  if (detected.platform !== direction) {
    const recommended = detected.platform === "ps1" ? "PS1 to PC" : "PC to PS1";
    report(detected.format + " detected. Select " + recommended + " to convert it.", true);
    return;
  }
  report(detected.format + " detected · " + detected.saves.length + (detected.saves.length === 1 ? " save" : " saves"));
  const results = [];
  detected.saves.forEach((save, index) => {
    const row = document.createElement("li");
    const info = document.createElement("div");
    const name = document.createElement("strong");
    const detail = document.createElement("span");
    const button = document.createElement("button");
    name.textContent = (save.slot === null ? "" : "Slot " + (save.slot + 1) + " · ") + save.character + " · " + save.area;
    detail.textContent = RE1.modes[save.mode] + " · Save count " + save.count;
    info.append(name, detail);
    try {
      const result = direction === "ps1"
        ? RE1.toPC(save, { edition: edition.value, date: new Date(conversionDate + index * 1000) })
        : RE1.toPS1(save, { edition: edition.value, slot: Number(byId("slot").value), container: byId("container").value });
      button.type = "button";
      const format = direction === "ps1" ? "DAT" : byId("container").value.toUpperCase();
      button.textContent = "Download " + format;
      button.setAttribute("aria-label", button.textContent + " for " + name.textContent);
      button.addEventListener("click", () => download(result));
      results.push(result);
      row.append(info, button);
    } catch (error) {
      const reason = document.createElement("p");
      reason.className = "error";
      reason.textContent = error.message;
      info.append(reason);
      row.append(info);
    }
    slots.append(row);
  });
  if (detected.saves.length > 1 && results.length > 0) {
    downloadAll.textContent = results.length === detected.saves.length
      ? "Download all (ZIP)" : "Download available saves (ZIP)";
    downloadAll.onclick = () => download({
      bytes: createSaveZip(results),
      filename: "RE1-PC-saves.zip",
    }, "application/zip");
    downloadAll.hidden = false;
  }
}

async function load(file) {
  if (!file) return;
  const request = ++selection;
  detected = null;
  render();
  report("Reading " + file.name + "…");
  try {
    if (file.size > 131072) throw new Error("This file is larger than a raw PS1 memory card.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (request !== selection) return;
    detected = RE1.inspect(bytes);
    directionRadios.find((radio) => radio.value === detected.platform).checked = true;
    conversionDate = Date.now();
    render();
  } catch (error) {
    if (request === selection) report(error.message, true);
  }
}

fileInput.addEventListener("change", () => load(fileInput.files[0]));
for (const control of [...directionRadios, edition, byId("slot"), byId("container")]) {
  control.addEventListener("change", render);
}
drop.addEventListener("dragover", (event) => {
  event.preventDefault();
  drop.classList.add("dragging");
});
drop.addEventListener("dragleave", (event) => {
  if (!drop.contains(event.relatedTarget)) drop.classList.remove("dragging");
});
drop.addEventListener("drop", (event) => {
  event.preventDefault();
  drop.classList.remove("dragging");
  fileInput.value = "";
  load(event.dataTransfer.files[0]);
});
