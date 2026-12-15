const { sin, cos, PI, min, max, round, hypot } = Math;
const turn = 2 * PI;
function ease(value) {
  const x = min(1, max(0, value));
  return x * x * (3 - 2 * x);
}

// Keep the real heading and paragraphs in flow. Only transform the words;
// their untransformed line breaks and reading order survive the whole shot.
function gravity(copy, stage) {
  const words = [];
  for (const block of copy.children) {
    const parts = block.textContent
      .trim()
      .split(/\s+/)
      .map((text) => {
        const span = document.createElement("span");
        span.textContent = text;
        span.style.display = "inline-block";
        words.push({ span });
        return span;
      });
    block.replaceChildren(
      ...parts.flatMap((span, i) => (i ? [" ", span] : [span])),
    );
  }

  let start, last, length, halfWidth;
  const rows = [];
  function measure(h) {
    for (const { span } of words) span.style.transform = "";
    const top = stage.getBoundingClientRect().top;
    const box = copy.getBoundingClientRect();
    // On a short screen let the reader scroll through the copy before
    // pinning the orbit, rather than covering the last lines with it.
    const extra = max(0, box.bottom - top - h * 0.58);
    start = max(h * 0.59, box.bottom - top + h * 0.19) - extra;
    // Measure real line breaks and word spacing, including the shorter
    // last line of each paragraph. No new wrapping during the shot.
    halfWidth = box.width / 2;
    rows.length = 0;
    let row;
    for (const word of words) {
      const rect = word.span.getBoundingClientRect();
      const y = rect.top + rect.height / 2 - top - extra;
      if (!row || y !== row.y) {
        row = { y, words: [] };
        rows.push(row);
      }
      word.x = rect.left + rect.width / 2 - box.left - halfWidth;
      word.offset = 1 + word.x / halfWidth;
      row.width = word.offset + rect.width / (2 * halfWidth);
      row.words.push(word);
    }
    // The pull travels up from the nearest line, overlapping several
    // baselines. Short lines start the next curl sooner than full ones.
    length = 0;
    let delay = 0;
    const stagger = 0.38 + max(0, 1 - halfWidth / 300) * 0.4;
    for (const line of rows.reverse()) {
      line.at = delay;
      length = max(length, delay + line.width);
      delay += stagger + line.width * 0.26;
    }
    stage.style.setProperty("--extra", extra + "px");
    last = -1;
  }

  function move(p, cy) {
    if (p === last) return;
    last = p;
    if (p === 1) {
      for (const { span } of words) span.style.transform = "scale(0)";
      return;
    }
    const end = 1.56;
    const front = p * (length + end);
    const follow = 0.27;
    for (const row of rows) {
      const s = front - row.at;
      const edge = (s - 1) * halfWidth;
      const gap = cy - row.y;
      const sag = max(0, gap - halfWidth * 1.08) * ease(s / 1.85);
      // Keep the unbent part of each line together. On phones let it
      // follow the falling words down instead of stretching the spaces.
      const flat =
        edge > 0 || sag
          ? `translate(${-max(0, edge) * (1 - follow)}px,${sag}px)`
          : "";
      const inner = ease((s - 0.68) / 2.05);
      const rx = halfWidth * (0.77 - 0.38 * inner);
      for (const { span, x, offset } of row.words) {
        const a = s - offset;
        if (a <= 0 || a >= end) {
          span.style.transform = a > 0 ? "scale(0)" : flat;
          continue;
        }
        const phase = ease((a - 0.36) / 1.15);
        const theta = (a * PI) / 2 + 1.1 * max(0, a - 0.48) ** 2;
        const drift = sin((offset + row.at) * 87) * phase;
        // Spiral to a point so words don't pop out of the smaller orbit.
        const fall = ease((a - 1.1) / (end - 1.1));
        const rho =
          (1 - fall) * (1 + 0.045 * drift) * (1 - 0.26 * inner * phase);
        const ry =
          (gap - sag) * (1 - phase) + halfWidth * (0.59 - 0.28 * inner) * phase;
        const radius = rx + ((2 * halfWidth) / PI - rx) * (1 - ease(a));
        const bend =
          min(edge, 0) + max(edge, 0) * follow * (1 - ease((a - 0.5) / 0.56));
        const dx = bend - radius * rho * sin(theta) - x;
        const dy = gap - ry * rho * cos(theta);
        const angle = -theta * (0.65 + 0.35 * phase) + 0.44 * drift;
        const size =
          (1 +
            (min(1.05, (ry / halfWidth) * 1.8, (rx / halfWidth) * 1.55) - 1) *
              ease(a * 1.75)) *
          rho *
          (1 - 0.58 * ease((a - 0.72) / 0.56));
        span.style.transform = `translate(${dx}px,${dy}px) rotate(${angle}rad) scale(${size})`;
      }
    }
  }
  return {
    measure,
    move,
    letters: words.map(({ span }) => span.textContent).join(""),
    get start() {
      return start;
    },
  };
}

// The profile stays in document flow. Pull it up to meet the expanding
// rim, then give the page back its normal layout as the stage scrolls out.
const swallowed = 0.65;
const orbitEnd = 0.29; // Fraction of the reveal while the trails still spin.
function reveal(host, card, letters) {
  const lines = [...card.querySelectorAll("h2, p, .profile-bio > div")];
  const css = getComputedStyle(card);
  const track = getComputedStyle(host);
  const sparks = Array.from({ length: 210 }, (_, i) => ({
    angle: i * 2.4,
    delay: 0.09 * (1 + sin(i * 39)),
    reach: 0.5 + 0.5 * cos(i * 63),
    mark: i % 3 ? letters[i % letters.length] : i % 2 ? "+" : "*",
  }));
  let width,
    height,
    corner,
    gap,
    top,
    last,
    active = false;
  // Tabbing to a link must not leave focus on a still-clipped row.
  card.addEventListener("focusin", () => {
    if (active && last < 1) {
      window.scrollBy(
        0,
        Math.ceil(host.getBoundingClientRect().bottom - window.innerHeight),
      );
    }
  });
  function measure(h) {
    width = card.offsetWidth;
    height = card.offsetHeight;
    corner = parseFloat(css.borderTopLeftRadius);
    gap = parseFloat(track.marginBottom);
    top = max(16, (h - height) / 2);
    last = -1;
  }

  function reset() {
    if (!active) return;
    active = false;
    card.style.translate =
      card.style.zIndex =
      card.style.position =
      card.style.clipPath =
        "";
    for (const line of lines) {
      line.style.opacity = line.style.translate = line.style.pointerEvents = "";
    }
    last = -1;
  }

  function draw(ctx, q, r, w, h, bottom, ink) {
    if (q <= 0 || bottom <= 0) {
      reset();
      return;
    }
    if (!active) {
      active = true;
      card.style.position = "relative";
      card.style.zIndex = "102";
    }
    // Move from the middle of the sticky viewport back into normal flow.
    const natural = bottom + gap;
    const release = max(0, natural / (h + gap));
    const move = ease((q - 0.16) / 0.44);
    const rx = r + (width / 2 - r) * move;
    const ry = r + (height / 2 - r) * ease((q - 0.16) / 0.39);
    const y = (top - (h - height) / 2) * move;
    const shift =
      q === 1 ? (top - h - gap) * release : y + (h - height) / 2 - natural;
    card.style.translate = `0 ${shift}px`;
    if (q !== last) {
      last = q;
      card.style.clipPath =
        move === 1
          ? ""
          : `inset(${height / 2 - ry}px ${width / 2 - rx}px round ${r + (corner - r) * move}px)`;
      lines.forEach((line, i) => {
        // Keep the first lines inside the expanding edge, then settle
        // the rows into their original layout in reading order.
        const show = ease((q - 0.36 - i * 0.068) / 0.2);
        line.style.opacity = show === 1 ? "" : show;
        line.style.pointerEvents = show < 0.5 ? "none" : "";
        line.style.translate =
          show === 1
            ? ""
            : `${width / 2 - rx}px ${height / 2 - ry + (1 - show) * 12}px`;
      });
    }

    if (q === 1) return;
    const burst = max(0, (q - 0.12) / 0.88);
    if (burst) {
      ctx.textAlign = "center";
      ctx.fillStyle = ink;
      ctx.font = "bold 13px monospace";
      const range = min(850, hypot(w, h) * 0.55);
      for (const s of sparks) {
        const f = min(1, max(0, (burst - s.delay) / (1 - s.delay)));
        if (!f) continue;
        const wave = 1 - (1 - f) ** 3;
        const a = s.angle + 0.6 * wave;
        const d = r + wave * range * (0.17 + 0.82 * s.reach);
        ctx.globalAlpha =
          ease(f * 12) * (1 - ease((f - 0.24) / 0.76)) * (0.3 + 0.7 * s.reach);
        ctx.fillText(s.mark, d * cos(a), d * sin(a));
      }
    }
    // The rim becomes the panel border, with clear space for the real copy.
    ctx.beginPath();
    ctx.roundRect(-rx, y - ry, 2 * rx, 2 * ry, r + (corner - r) * move);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "destination-out";
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1 - ease((q - 0.48) / 0.15);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  return { draw, measure, reset };
}

// Cache the punctuation once; only its position and orientation change.
function portal(canvas, copy, bio) {
  const ctx = canvas.getContext("2d");
  const palette = getComputedStyle(canvas);
  const inkColor = palette.getPropertyValue("--link");
  let w, h, scale, base, trails;
  const marks = ")}|";
  const glyphs = document.createElement("canvas").getContext("2d");
  const cell = 40;
  glyphs.font = "bold 36px monospace";
  glyphs.fillStyle = inkColor;
  for (let i = 0; i < marks.length; i++) {
    const box = glyphs.measureText(marks[i]);
    glyphs.fillText(
      marks[i],
      (i + 0.5) * cell +
        (box.actualBoundingBoxLeft - box.actualBoundingBoxRight) / 2,
      (cell + box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2,
    );
  }

  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    scale = min(2, devicePixelRatio, 2880 / max(w, h));
    canvas.width = round(w * scale);
    canvas.height = round(h * scale);
    copy?.measure(h);
    bio?.measure(h);
    base = min(88, (copy ? h : innerHeight) * 0.105, max(40, w * 0.061));
    // Reuse the same layout after resizing and when scrolling backwards.
    let seed = 71;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    trails = Array.from({ length: round(base * 5.8) }, (_, i) => {
      const depth = random() ** 0.86;
      return {
        distance: 1.02 + 3.24 * depth,
        offset: random() * turn,
        size: 0.72 + 0.45 * random(),
        alpha: (1 - 0.83 * depth) * (0.72 + 0.28 * random()),
        glyph: (i % marks.length) * cell,
      };
    });
  }

  // Reserve the extra height for short screens before the first paint.
  resize();
  return (progress, t, bottom) => {
    if (canvas.clientWidth !== w || canvas.clientHeight !== h) resize();
    const p = min(1, progress / swallowed);
    const q = max(0, (progress - swallowed) / (1 - swallowed));
    const pull = ease((p - 0.58) / 0.42);
    const cx = w / 2;
    const start = copy?.start ?? h / 2;
    const cy = start + (h / 2 - start) * ease((p - 0.32) / 0.68);
    const pinch = ease(q / 0.16);
    const orbitSize = base * (1 + 0.16 * pull) * (1 - 0.53 * pinch);
    const r = orbitSize * 0.85;
    copy?.move(p, cy);
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Distribute the glyphs across a disc, not on fixed rings. Each radius
    // has its own speed, so the gaps and clusters drift as the disc turns.
    const tilt = 0.275;
    const disperse = ease((q - 0.1) / (orbitEnd - 0.1));
    for (const trail of trails) {
      if (disperse === 1) break;
      const radius = orbitSize * trail.distance * (1 + disperse);
      const angle =
        trail.offset - (t * 0.94 + p * 4.14 + pinch * 1.7) / trail.distance;
      const x = cos(angle),
        y = sin(angle);
      const gap = radius * hypot(x, y * tilt) - r;
      if (gap < 0) continue;

      // Project the tangent as well, foreshortening the punctuation at the sides.
      const tangent = hypot(x * tilt, y);
      const unit = scale / tangent;
      const u = x * tilt * unit,
        v = y * unit;
      const size = (6 + orbitSize * 0.17) * trail.size;
      const length = size * (0.23 + 0.89 * tangent);
      const width = size * 0.68;
      ctx.globalAlpha = trail.alpha * ease(gap / (size * 0.4)) * (1 - disperse);
      ctx.setTransform(
        u,
        v,
        -v,
        u,
        (cx + radius * x) * scale,
        (cy + radius * y * tilt) * scale,
      );
      ctx.drawImage(
        glyphs.canvas,
        trail.glyph,
        0,
        cell,
        cell,
        -width / 2,
        -length / 2,
        width,
        length,
      );
    }

    ctx.setTransform(scale, 0, 0, scale, cx * scale, cy * scale);
    ctx.globalAlpha = 1;
    bio?.draw(ctx, q, r, w, h, bottom, inkColor);
    if (q > 0) return;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, turn);
    ctx.globalCompositeOperation = "destination-out";
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = inkColor;
    ctx.stroke();
  };
}

export function mount(root, reduced) {
  const stage = root.querySelector(".stage");
  const viewport = root.querySelector(".viewport");
  const canvas = root.getElementById("orbit");
  stage.hidden = false;
  if (reduced) {
    // Replace the reserved space with a static orbit below the untouched copy.
    stage.classList.add("static");
    viewport.style.height = root.host.style.paddingBottom;
    root.host.style.paddingBottom = "";
    const draw = portal(canvas, null);
    new ResizeObserver(() => draw(0, 0)).observe(viewport);
    return;
  }

  const copy = gravity(root.host.querySelector(".about-site"), stage);
  const card = document.querySelector(".about-profile");
  const bio = reveal(root.host, card, copy.letters);
  const draw = portal(canvas, copy, bio);
  let visible = false,
    dirty = true;
  let spin = 0,
    last = 0,
    progress = 0,
    bottom,
    frame;

  function tick(now) {
    if (dirty || now - last >= 1000 / 30 - 1) {
      spin += (now - last) / 1000;
      last = now;
      if (dirty) {
        const track = root.host.getBoundingClientRect();
        bottom = track.bottom;
        const extra = stage.clientHeight - viewport.clientHeight;
        progress = min(
          1,
          max(0, -(track.top + extra) / (track.height - stage.clientHeight)),
        );
        dirty = false;
      }
      draw(progress, spin, bottom);
    }
    // The rest of the burst and handoff only change on scroll.
    frame =
      progress < swallowed + (1 - swallowed) * orbitEnd
        ? requestAnimationFrame(tick)
        : null;
  }

  function update() {
    dirty = true;
    if (!visible || document.hidden) {
      cancelAnimationFrame(frame);
      frame = null;
    } else if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  new ResizeObserver(update).observe(stage);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) bio.reset();
    update();
  }).observe(viewport);
  window.addEventListener("scroll", () => {
    if (visible) update();
  });
  document.addEventListener("visibilitychange", update);
}
