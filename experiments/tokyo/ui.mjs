import {createRenderer, modelBounds} from "../awaji/renderer.mjs";
import {buildBundle, readRecipe, maxCount} from "./bundle.mjs";
import {repeatHuggingBundle} from "./rasen.mjs";
import {repeatSideBySide} from "./repeat.mjs";
import {productCandidate} from "./candidates.mjs";
import {makeLeafRepeat} from "./leaf-repeat.mjs";

const byId = id => document.getElementById(id);
const canvas = byId("bundle-view"), template = byId("template");
const lane = byId("lane"), laneColor = byId("lane-color");
const fit = byId("fit");
const firstFields = Object.fromEntries(["count", "diameter", "gap"].map(name => [name, byId(name)]));
const additionalGroups = byId("additional-groups"), groupControls = byId("group-controls");
const firstGroup = byId("first-group");

const query = byId("query"), filter = byId("filter"), results = byId("results");
const ranges = ["azimuth", "elevation", "zoom"].map(byId);
const saveRepeat = byId("save-repeat"), status = byId("bundle-status");
const initial = {format: "mizuhiki-bundle", version: 1, count: 3, diameter: 0.8, gap: 0.25, fit: "grow", colors: []};
let current;

async function json(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("データを読み込めません。");
  return response.json();
}

function message(text, error = false) {
  status.textContent = text;
  status.dataset.error = String(error);
}

function download(data, suffix) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + "\n"], {type: "application/json"}));
  link.href = url;
  link.download = current.recipe.template + "-" + suffix + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function start() {
  const files = ["../trace.json", "../trace-awaji-photo.json", "../trace-eight.json", "hiraume-front.json", "ume-walker.json",
    "../catalog/traces/hugging-awaji.json", "clef-upper.json", "wave-cross.json", "tamago-band.json", "leaf-outer-arc.json"];
  const [inventory, cases, photoAudit, ...references] = await Promise.all([json("inventory.json"), json("cases.json"), json("product-photos.json"), ...files.map(json)]);
  const awaji = references.find(trace => trace.id === "awaji-washilabo-01");
  references.push(...[1,2,3,4].map(rows => makeLeafRepeat(awaji, {rows}).trace));
  const traces = new Map(references.map(trace => [trace.id, trace]));

  template.append(...references.map(trace => new Option(trace.name, trace.id)));
  const recent = new Map();
  const renderer = createRenderer(canvas);
  const draw = () => {
    if (current) renderer.draw(current, ...ranges.map(control => control.valueAsNumber));
  };
  const groupsFor = recipe => recipe.version === 2 ? recipe.groups : [recipe];

  function suggested(trace) {
    if (!trace.strands) {
      const single = recent.get(1) ?? initial;
      return {...single, template: trace.id};
    }
    const saved = recent.get(trace.id);
    if (saved) return {...saved, groups: trace.strands.map(({id}) => saved.groups.find(group => group.id === id))};
    return {format: initial.format, version: 2, template: trace.id, fit: initial.fit,
      groups: trace.strands.map(({id, color}) => ({id, count: 2, diameter: initial.diameter,
        gap: initial.gap, colors: Array(maxCount).fill(color)}))};
  }

  const groupLabel = (trace, id) => trace.strands?.find(strand => strand.id === id)?.label ?? id;
  let activeFields = [firstFields];
  function setFields(recipe) {
    const groups = groupsFor(recipe), trace = traces.get(recipe.template);
    firstGroup.hidden = groups.length === 1;
    firstGroup.textContent = groups.length > 1 ? groupLabel(trace, groups[0].id) : "";
    const addedFields = groups.slice(1).map(group => {
      const fieldset = groupControls.content.firstElementChild.cloneNode(true);
      fieldset.dataset.group = group.id;
      fieldset.querySelector("legend").textContent = groupLabel(trace, group.id);
      const fields = Object.fromEntries([...fieldset.querySelectorAll("input")].map(input => [input.name, input]));
      return {fieldset, fields};
    });
    additionalGroups.replaceChildren(...addedFields.map(({fieldset}) => fieldset));
    activeFields = [firstFields, ...addedFields.map(({fields}) => fields)];
    groups.forEach((group, i) => {
      for (const [field, input] of Object.entries(activeFields[i])) input.value = group[field];
    });
    fit.value = recipe.fit;
  }

  function colorSlot() {
    const ids = current.strands[Number(lane.value)].id.split(".");
    const index = Number(ids.at(-1).slice(1)) - 1;
    const group = current.recipe.version === 2 ? current.recipe.groups.find(group => group.id === ids[0]) : current.recipe;
    return {colors: group.colors, index};
  }
  function updateColor() {
    const {colors, index} = colorSlot();
    laneColor.value = colors[index];
  }
  template.addEventListener("change", () => setFields(suggested(traces.get(template.value))));

  function apply(value) {
    const trace = traces.get(value.template);
    if (!trace) throw new Error("基準資料が見つかりません。");
    const next = buildBundle(trace, value);
    renderer.setGeometry(next);
    current = next;
    const size = modelBounds(next).halfExtents.map(half => (2 * half).toFixed(1)).join(" × ");
    const {recipe} = next;
    template.value = recipe.template;
    recent.set(recipe.version === 1 ? 1 : recipe.template, recipe);
    setFields(recipe.version === 2 ? {...recipe, groups: trace.strands.map(({id}) =>
      recipe.groups.find(group => group.id === id))} : recipe);
    const selected = lane.selectedOptions[0]?.dataset.id;
    lane.replaceChildren(...next.strands.map(({id}, i) => {
      const names = id.split(".");
      const label = names.length === 1 ? id : groupLabel(trace, names[0]) + " " + names[1];
      const option = new Option(label, i);
      option.dataset.id = id;
      return option;
    }));
    lane.value = Math.max(0, next.strands.findIndex(strand => strand.id === selected));
    updateColor();
    saveRepeat.disabled = !["awaji-tsuda-01", "hugging-awaji"].includes(recipe.template);
    byId("bundle-stats").textContent =
      `紐 ${next.strands.length}本 · 交差 ${next.crossings.length}件 · 中心線 ${next.scale.toFixed(2)}倍 · 幅 × 高さ × 奥行 ${size}（設計単位）`;
    const source = byId("bundle-source");
    source.hidden = !trace.scope;
    if (trace.scope) {
      const link = document.createElement("a");
      link.textContent = "出典";
      link.href = trace.source;
      source.replaceChildren(trace.scope, " ", link);
    }
    message("交差順・経路の間隔・曲げのチェックを通過。");
    draw();
  }

  function applySafely(value) {
    try {
      apply(readRecipe(value));
    } catch (error) {
      message(error.message + " 表示は直前の成立形状です。", true);
    }
  }

  byId("bundle-form").addEventListener("submit", event => {
    event.preventDefault();
    const settings = suggested(traces.get(template.value));
    const groups = groupsFor(settings).map((group, i) => ({...group,
      ...Object.fromEntries(Object.entries(activeFields[i]).map(([name, input]) => [name, input.valueAsNumber]))
    }));
    applySafely({...settings, ...(settings.version === 2 ? {groups} : groups[0]), fit: fit.value});
  });
  lane.addEventListener("change", updateColor);
  laneColor.addEventListener("input", () => {
    const {scene, strands} = current;
    const index = Number(lane.value);
    const slot = colorSlot();
    slot.colors[slot.index] = laneColor.value;
    scene.cords[index].color = laneColor.value;
    strands[index].color = laneColor.value;
    renderer.setGeometry(current);
    draw();
  });
  byId("save-recipe").addEventListener("click", () => download(current.recipe, "settings"));
  byId("save-scene").addEventListener("click", () => download(current.scene, "scene"));
  saveRepeat.addEventListener("click", () => {
    try {
      const scene = current.recipe.template === "hugging-awaji" ? repeatHuggingBundle(current).scene : repeatSideBySide(current);
      download(scene, "repeat-scene");
      message("連続経路を検証し、3Dシーンを保存しました。");
    } catch (error) {
      message(error.message, true);
    }
  });
  byId("load-recipe").addEventListener("change", async event => {
    try {
      const file = event.target.files[0];
      if (file) applySafely(JSON.parse(await file.text()));
    } catch (error) {
      message("設定ファイルを読み込めません。 " + error.message, true);
    } finally {
      event.target.value = "";
    }
  });

  for (const control of ranges) control.addEventListener("input", draw);
  new ResizeObserver(draw).observe(canvas);
  let drag;
  canvas.addEventListener("pointerdown", event => {
    canvas.setPointerCapture(event.pointerId);
    drag = {x: event.clientX, y: event.clientY, azimuth: ranges[0].valueAsNumber, elevation: ranges[1].valueAsNumber};
  });
  canvas.addEventListener("pointermove", event => {
    if (!drag) return;
    const degrees = drag.azimuth + (event.clientX - drag.x) * 0.7;
    ranges[0].value = ((degrees + 180) % 360 + 360) % 360 - 180;
    ranges[1].value = Math.max(-90, Math.min(90, drag.elevation + (event.clientY - drag.y) * 0.7));
    draw();
  });
  canvas.addEventListener("lostpointercapture", () => { drag = undefined; });

  function showInventory() {
    const term = query.value.trim().toLowerCase();
    const items = inventory.entries.map(entry => ({entry, candidate: productCandidate(entry)})).filter(({entry, candidate}) => {
      const note = cases[entry.path];
      const photo = photoAudit.entries[entry.path];
      const selected = filter.value === "all" || filter.value === entry.category ||
        (filter.value === "reviewed" && note) || (filter.value === "photo" && photo);
      return selected && [entry.path, entry.label, note?.name, note?.finding, candidate?.name, candidate?.series, photo?.visible, photo?.needed].join(" ").toLowerCase().includes(term);
    });
    results.replaceChildren(...items.map(({entry, candidate}) => {
      const note = cases[entry.path];
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = entry.url;
      link.textContent = note?.name ?? entry.label ?? entry.path;
      const detail = document.createElement("p");
      detail.textContent = note?.finding ?? (candidate
        ? candidate.name + " · 公開名称による分類。要確認 " + candidate.needed
        : "サイトマップに登録・経路は未調査");
      item.append(link, detail);
      const photo = photoAudit.entries[entry.path];
      if (photo) {
        const evidence = document.createElement("p");
        const source = document.createElement("a");
        source.href = photo.image;
        source.textContent = "索引の写真";
        evidence.append("写真で確認 " + photo.visible + "。要確認 " + photo.needed + "。 ", source);
        item.append(evidence);
      }
      if (note?.model) {
        const model = document.createElement("a");
        model.href = "../scene/?knot=" + encodeURIComponent(note.model);
        model.textContent = "確認できた結びを3Dで表示";
        detail.append(" · ", model);
      }
      if (note?.study) {
        const study = document.createElement("a");
        study.href = "../scene/?work=" + encodeURIComponent(note.study);
        study.textContent = note.studyLabel ?? "3層の配置試験を表示";
        detail.append(" · ", study);
      }
      const reference = traces.get(note?.template);
      if (reference) {
        const button = document.createElement("button");
        button.textContent = reference.name.split(" · ")[0] + "の展開実験を表示";
        button.addEventListener("click", () => {
          applySafely(suggested(reference));
          template.focus();
        });
        item.append(button);
      }
      return item;
    }));
    byId("inventory-count").textContent = `表示 ${items.length}件 / 公開ページ ${inventory.entries.length}件 · ${inventory.accessed}取得`;
  }
  filter.addEventListener("change", showInventory);
  query.addEventListener("input", showInventory);
  showInventory();
  const fromUrl = traces.get(new URLSearchParams(location.search).get("template"));
  apply(suggested(fromUrl ?? references[0]));
}

start().catch(error => message(error.message, true));











