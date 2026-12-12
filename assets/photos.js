(function() {
  var grid = document.querySelector('[data-photo-grid]');
  var dlg = document.querySelector('[data-lightbox]');
  if (!grid || !dlg || typeof dlg.showModal !== 'function') return;

  var view = dlg.querySelector('[data-lb-img]');
  var status = dlg.querySelector('[data-lb-status]');
  var caption = dlg.querySelector('[data-lb-caption]');
  var btnPrev = dlg.querySelector('[data-lb-prev]');
  var btnNext = dlg.querySelector('[data-lb-next]');
  var btnClose = dlg.querySelector('[data-lb-close]');
  var photos = Array.prototype.slice.call(grid.querySelectorAll('.photo'));
  var current = 0;
  var request = 0;
  var loadingTimer = 0;
  var opener;
  var warmed = new Map();
  var loadedUrls = new Set();

  // Keep scrolling native on touch screens and desktops alike.
  var motion = matchMedia('(prefers-reduced-motion: no-preference)');
  var tiles = [];
  var frame = 0;
  var lastY, lastTime, gridBottom;
  var speed = 0;
  var bend = 0;

  function measure() {
    var bounds = grid.getBoundingClientRect();
    var top = bounds.top + scrollY;
    gridBottom = top + bounds.height;
    tiles = photos.map(function(photo) {
      var el = photo.parentElement;
      return {
        el: el,
        top: top + el.offsetTop,
        height: el.offsetHeight,
        axis: bounds.width / 2 - el.offsetLeft
      };
    });
    tiles.forEach(function(tile) {
      tile.el.style.transformOrigin = tile.axis + 'px 0';
    });
  }

  function draw(now) {
    var y = scrollY;
    var dt = lastTime ? Math.min(64, now - lastTime) : 16;
    // Smooth discrete wheel steps, then let the bend relax after scrolling.
    speed = Math.min(1, speed * Math.exp(-dt / 210) + Math.abs(y - lastY) / 340);
    bend += (speed - bend) * (1 - Math.exp(-dt / 65));
    lastTime = now;
    lastY = y;

    var half = innerHeight / 2;
    var remaining = (gridBottom - y - innerHeight) / half;
    // Once the last row is flat, clear transforms without scheduling a decay.
    if (remaining <= 0) speed = bend = 0;
    frame = speed + bend > 0.005 ? requestAnimationFrame(draw) : 0;
    var strength = frame ? bend * Math.min(1, remaining) : 0;

    function scaleAt(distance) {
      var depth = Math.min(1, Math.max(0, distance / half));
      return 1 + strength * (0.28 * depth * depth - 0.065);
    }

    tiles.forEach(function(tile) {
      var top = tile.top - y - half;
      var bottom = top + tile.height;
      var style = tile.el.style;
      if (!strength || bottom < -half * 1.1 || top > half) {
        if (style.transform) style.transform = '';
        return;
      }
      // Project both edges from the same viewport center. Matching edge
      // scales keep staggered masonry tiles aligned even at different heights.
      var topScale = scaleAt(top);
      var bottomScale = scaleAt(bottom);
      var ratio = topScale / bottomScale;
      var stretch = (bottom * bottomScale - top * topScale) / tile.height;
      var perspective = (ratio - 1) / tile.height;
      style.transform = 'translateY(' + top * (topScale - 1) + 'px) matrix3d(' +
        topScale + ',0,0,0, 0,' + stretch * ratio + ',0,' + perspective + ', 0,0,1,0, 0,0,0,1)';
    });
  }

  function onScroll() {
    if (frame) return;
    lastTime = 0;
    frame = requestAnimationFrame(draw);
  }

  function updateMotion() {
    if (motion.matches) {
      lastY = scrollY;
      observer.observe(grid);
      window.addEventListener('scroll', onScroll, { passive: true });
    } else {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
      frame = speed = bend = 0;
      tiles.forEach(function(tile) {
        tile.el.style.transform = tile.el.style.transformOrigin = '';
      });
    }
  }

  var observer = new ResizeObserver(measure);
  motion.addEventListener('change', updateMotion);
  updateMotion();

  function clearLoading() {
    clearTimeout(loadingTimer);
    loadingTimer = 0;
    status.removeAttribute('data-loading');
    status.textContent = '';
  }

  function imageFor(url) {
    if (loadedUrls.has(url)) return Promise.resolve(true);
    if (warmed.has(url)) return warmed.get(url);

    var image = new Image();
    image.decoding = 'async';
    var promise = new Promise(function(resolve) {
      image.onload = function() {
        loadedUrls.add(url);
        // A decode rejection can happen even after a successful load (for
        // example, if the browser drops a decoded surface under memory
        // pressure). The loaded image is still usable as the lightbox source.
        if (typeof image.decode === 'function') {
          image.decode().then(function() { resolve(image); }, function() { resolve(image); });
        } else {
          resolve(image);
        }
      };
      image.onerror = function() { resolve(null); };
      image.src = url;
    }).then(function(result) {
      // Keep only in-flight Image objects alive. The browser's HTTP cache can
      // serve later requests without retaining every full-resolution bitmap.
      warmed.delete(url);
      return result;
    });

    warmed.set(url, promise);
    return promise;
  }

  function warmPhoto(index) {
    var photo = photos[(index + photos.length) % photos.length];
    var img = photo.querySelector('img');
    var url = img.getAttribute('data-full') || img.currentSrc || img.src;
    if (!loadedUrls.has(url)) imageFor(url);
  }

  function show(index) {
    current = (index + photos.length) % photos.length;
    var thumb = photos[current].querySelector('img');
    var id = ++request;
    var thumbnailUrl = thumb.currentSrc || thumb.src;
    var fullUrl = thumb.getAttribute('data-full') || thumbnailUrl;

    clearLoading();
    view.alt = thumb.alt;
    view.hidden = false;
    caption.textContent = (current + 1) + ' / ' + photos.length;

    if (fullUrl === thumbnailUrl || loadedUrls.has(fullUrl)) {
      view.src = fullUrl;
      warmPhoto(current + 1);
      warmPhoto(current - 1);
      return;
    }

    view.src = thumbnailUrl;
    loadingTimer = setTimeout(function() {
      if (id !== request || !dlg.open) return;
      status.setAttribute('data-loading', '');
      status.textContent = 'Loading full-size photo…';
    }, 250);

    imageFor(fullUrl).then(function(image) {
      if (id !== request || !dlg.open) return;
      clearLoading();
      if (!image) {
        status.textContent = 'Full-size photo failed to load; showing preview.';
        return;
      }
      view.src = fullUrl;
      warmPhoto(current + 1);
      warmPhoto(current - 1);
    });
  }

  photos.forEach(function(btn, index) {
    btn.addEventListener('pointerenter', function() { warmPhoto(index); }, { once: true });
    btn.addEventListener('focus', function() { warmPhoto(index); }, { once: true });
    btn.addEventListener('click', function() {
      opener = btn;
      dlg.showModal();
      show(index);
    });
  });

  btnPrev.addEventListener('click', function() { show(current - 1); });
  btnNext.addEventListener('click', function() { show(current + 1); });
  btnClose.addEventListener('click', function() { dlg.close(); });

  dlg.addEventListener('keydown', function(event) {
    if (event.key === 'ArrowLeft') { event.preventDefault(); show(current - 1); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); show(current + 1); }
  });

  dlg.addEventListener('close', function() {
    request++;
    clearLoading();
    view.hidden = true;
    view.removeAttribute('src');
    if (opener) opener.focus({ preventScroll: true });
  });
})();
