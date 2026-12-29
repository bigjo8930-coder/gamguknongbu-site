/* ==========================================================================
   지리산골 감국농부 — minimal interactive script
   - 모바일 메뉴 토글
   - 품종 탭 (varieties.html)
   - 갤러리 슬라이더 (prev/next/dots/touch swipe, 4초 자동 슬라이드쇼 + 일시정지/재생)
   - 라이트박스 (갤러리·게시글 사진 크게 보기)
   - 맨 위로 버튼
   External dependencies: none.
   ========================================================================== */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* 라이트박스가 열린 동안 갤러리 자동 슬라이드쇼를 잠시 멈춘다 */
  var lightboxOpen = false;
  var lightboxWatchers = [];
  function setLightboxOpen(open) {
    lightboxOpen = open;
    lightboxWatchers.forEach(function (fn) { fn(open); });
  }

  /* ---------- 1. Mobile menu ---------- */
  var header = document.querySelector('.site-header');
  var toggle = document.querySelector('.nav-toggle');
  var menu = document.getElementById('mobile-menu');
  if (toggle && menu) {
    var setMenu = function (open) {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
      menu.hidden = !open;
    };
    toggle.addEventListener('click', function () {
      setMenu(menu.hidden);
    });
    menu.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !menu.hidden) {
        setMenu(false);
        toggle.focus();
      }
    });
    document.addEventListener('click', function (e) {
      if (!menu.hidden && header && !header.contains(e.target)) setMenu(false);
    });
    var mq = window.matchMedia('(min-width: 900px)');
    var onMq = function (ev) {
      if (ev.matches) setMenu(false);
    };
    if (mq.addEventListener) mq.addEventListener('change', onMq);
    else if (mq.addListener) mq.addListener(onMq);
  }

  /* ---------- 2. Tabs (varieties.html) ---------- */
  var tabRoots = document.querySelectorAll('[data-tabs]');
  Array.prototype.forEach.call(tabRoots, function (root) {
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
    if (!tabs.length) return;
    var panels = tabs.map(function (t) {
      return document.getElementById(t.getAttribute('aria-controls'));
    });

    function activate(tab, focus) {
      tabs.forEach(function (t, i) {
        var selected = t === tab;
        t.setAttribute('aria-selected', selected ? 'true' : 'false');
        t.tabIndex = selected ? 0 : -1;
        if (panels[i]) panels[i].hidden = !selected;
      });
      if (focus) tab.focus();
      var key = tab.getAttribute('data-hash');
      if (key && window.history && history.replaceState) {
        try {
          history.replaceState(null, '', '#' + key);
        } catch (err) {
          /* file:// 등에서 실패해도 무시 */
        }
      }
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () {
        activate(tab, false);
      });
      tab.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = tabs[(i + 1) % tabs.length];
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === 'Home') next = tabs[0];
        else if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) {
          e.preventDefault();
          activate(next, true);
        }
      });
    });

    function fromHash() {
      var h = decodeURIComponent(location.hash.replace(/^#/, ''));
      if (!h) return;
      var match = tabs.filter(function (t) {
        return t.id === 'tab-' + h || t.getAttribute('aria-controls') === 'panel-' + h;
      })[0];
      if (match) activate(match, false);
    }
    fromHash();
    window.addEventListener('hashchange', fromHash);
  });

  /* ---------- 3. Gallery slider ---------- */
  var sliders = document.querySelectorAll('[data-slider]');
  Array.prototype.forEach.call(sliders, function (slider) {
    var track = slider.querySelector('.slider-track');
    if (!track) return;
    var slides = Array.prototype.slice.call(track.children);
    if (!slides.length) return;
    var viewport = slider.querySelector('.slider-viewport');
    var prevBtn = slider.querySelector('.slider-prev');
    var nextBtn = slider.querySelector('.slider-next');
    var dotsWrap = slider.querySelector('.slider-dots');
    var currentEl = slider.querySelector('[data-current]');
    var totalEl = slider.querySelector('[data-total]');
    var counterEl = slider.querySelector('.slider-counter');
    var index = 0;
    var dots = [];
    var AUTO_MS = 4000;
    var autoTimer = null;
    var paused = reduceMotion.matches; /* 모션 줄이기 설정이면 자동 시작 안 함(직접 재생 가능) */
    var pausedByUser = false;
    var holding = { hover: false, focus: false, touch: false, lightbox: false };
    var autoplayBtn = null;
    var autoplayText = null;

    if (totalEl) totalEl.textContent = String(slides.length);

    if (dotsWrap) {
      slides.forEach(function (s, i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'slider-dot';
        b.setAttribute('aria-label', i + 1 + '번 사진 보기');
        b.addEventListener('click', function () {
          go(i);
        });
        dotsWrap.appendChild(b);
        dots.push(b);
      });
    }

    /* 자동 슬라이드쇼 토글 버튼을 카운터 옆에 붙인다 */
    if (counterEl && counterEl.parentNode) {
      var controls = document.createElement('div');
      controls.className = 'slider-controls';
      counterEl.parentNode.insertBefore(controls, counterEl);
      controls.appendChild(counterEl);

      autoplayBtn = document.createElement('button');
      autoplayBtn.type = 'button';
      autoplayBtn.className = 'slider-autoplay';
      autoplayBtn.setAttribute('aria-pressed', 'false');
      autoplayBtn.setAttribute('aria-label', '자동 슬라이드쇼 일시정지');
      autoplayBtn.innerHTML =
        '<svg class="sa-icon sa-icon-pause" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>' +
        '<svg class="sa-icon sa-icon-play" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.2-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z"/></svg>' +
        '<span class="slider-autoplay-text"></span>';
      autoplayText = autoplayBtn.querySelector('.slider-autoplay-text');
      controls.appendChild(autoplayBtn);
    }

    function renderAutoplay() {
      if (!autoplayBtn) return;
      autoplayBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
      autoplayBtn.setAttribute('aria-label', paused ? '자동 슬라이드쇼 재생' : '자동 슬라이드쇼 일시정지');
      if (autoplayText) autoplayText.textContent = paused ? '일시정지됨' : '자동 재생 중';
    }

    function stopAuto() {
      if (autoTimer !== null) {
        window.clearTimeout(autoTimer);
        autoTimer = null;
      }
    }

    function isAutoHeld() {
      if (paused || document.hidden) return true;
      return holding.hover || holding.focus || holding.touch || holding.lightbox;
    }

    function scheduleAuto() {
      stopAuto();
      if (isAutoHeld()) return;
      autoTimer = window.setTimeout(function () {
        autoTimer = null;
        go(index + 1); /* go()가 다시 4초 타이머를 건다 */
      }, AUTO_MS);
    }

    function go(n) {
      index = (n + slides.length) % slides.length;
      track.style.transform = 'translateX(-' + index * 100 + '%)';
      slides.forEach(function (s, i) {
        var active = i === index;
        s.setAttribute('aria-hidden', active ? 'false' : 'true');
        var openBtn = s.querySelector('.slide-open');
        if (openBtn) openBtn.tabIndex = active ? 0 : -1;
      });
      /* 현재 보이는 슬라이드와 양옆 슬라이드 사진은 미리 불러와 빈 화면을 막는다 */
      [index, (index + 1) % slides.length, (index - 1 + slides.length) % slides.length].forEach(function (i) {
        var simg = slides[i].querySelector('img');
        if (simg && simg.getAttribute('loading') !== 'eager') {
          simg.setAttribute('loading', 'eager');
        }
      });
      dots.forEach(function (d, i) {
        d.setAttribute('aria-current', i === index ? 'true' : 'false');
      });
      if (currentEl) currentEl.textContent = String(index + 1);
      scheduleAuto(); /* 이동할 때마다 4초 타이머를 새로 시작해 두 번 건너뛰지 않게 한다 */
    }

    if (prevBtn) prevBtn.addEventListener('click', function () { go(index - 1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { go(index + 1); });

    if (autoplayBtn) {
      autoplayBtn.addEventListener('click', function () {
        paused = !paused;
        pausedByUser = paused;
        renderAutoplay();
        scheduleAuto();
      });
    }

    /* 사진 영역에 마우스를 올리면 멈추고, 벗어나면 다시 4초부터 */
    if (viewport) {
      viewport.addEventListener('pointerenter', function (e) {
        if (e.pointerType !== 'mouse') return;
        holding.hover = true;
        stopAuto();
      });
      viewport.addEventListener('pointerleave', function (e) {
        if (e.pointerType !== 'mouse') return;
        holding.hover = false;
        scheduleAuto();
      });
    }

    /* 키보드로 안쪽에 포커스가 머무는 동안 멈춘다(마우스 클릭 포커스는 제외) */
    slider.addEventListener('focusin', function (e) {
      var keyboard = true;
      try { keyboard = e.target.matches(':focus-visible'); } catch (err) { keyboard = true; }
      holding.focus = keyboard;
      if (keyboard) stopAuto();
      else scheduleAuto();
    });
    slider.addEventListener('focusout', function (e) {
      if (!holding.focus) return;
      if (e.relatedTarget && slider.contains(e.relatedTarget)) return;
      holding.focus = false;
      scheduleAuto();
    });

    /* 손가락으로 만지거나 스와이프하는 동안 멈춘다 */
    if (viewport) {
      viewport.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse') return;
        holding.touch = true;
        stopAuto();
      });
      ['pointerup', 'pointercancel'].forEach(function (evt) {
        viewport.addEventListener(evt, function (e) {
          if (e.pointerType === 'mouse') return;
          holding.touch = false;
          scheduleAuto();
        });
      });
    }

    /* 브라우저 탭이 가려지면 멈추고 돌아오면 다시 4초부터 */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stopAuto();
      else scheduleAuto();
    });

    /* 라이트박스가 열려 있는 동안 멈춘다 */
    lightboxWatchers.push(function (open) {
      holding.lightbox = open;
      if (open) stopAuto();
      else scheduleAuto();
    });
    if (lightboxOpen) { holding.lightbox = true; stopAuto(); }

    /* 모션 줄이기 설정이 바뀌면 자동 재생 상태를 따라간다 */
    var onReduceChange = function () {
      if (reduceMotion.matches) {
        paused = true;
        pausedByUser = false;
      } else if (!pausedByUser) {
        paused = false;
      }
      renderAutoplay();
      scheduleAuto();
    };
    if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', onReduceChange);
    else if (reduceMotion.addListener) reduceMotion.addListener(onReduceChange);

    /* Touch / pen swipe */
    var startX = null;
    var startY = null;
    if (viewport) {
      viewport.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse') return;
        startX = e.clientX;
        startY = e.clientY;
      });
      viewport.addEventListener('pointerup', function (e) {
        if (startX === null) return;
        var dx = e.clientX - startX;
        var dy = e.clientY - startY;
        startX = null;
        startY = null;
        if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy)) {
          go(dx < 0 ? index + 1 : index - 1);
        }
      });
      viewport.addEventListener('pointercancel', function () {
        startX = null;
        startY = null;
      });
    }

    slider.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        go(index - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        go(index + 1);
      }
    });

    renderAutoplay();
    go(0);
  });

  /* ---------- 4. Lightbox ---------- */
  (function initLightbox() {
    var items = Array.prototype.slice.call(document.querySelectorAll('[data-lightbox-src]'));
    if (!items.length) return;

    var modal = document.createElement('div');
    modal.className = 'lightbox';
    modal.hidden = true;
    modal.innerHTML =
      '<div class="lightbox-backdrop" data-lb-close></div>' +
      '<div class="lightbox-panel" role="dialog" aria-modal="true" aria-label="사진 크게 보기">' +
        '<button type="button" class="lightbox-close" data-lb-close aria-label="닫기">' +
          '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
        '</button>' +
        '<figure class="lightbox-figure">' +
          '<img class="lightbox-img" alt="">' +
          '<figcaption class="lightbox-caption"></figcaption>' +
        '</figure>' +
        '<div class="lightbox-bar">' +
          '<button type="button" class="lightbox-nav" data-lb-prev aria-label="이전 사진">' +
            '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>' +
          '</button>' +
          '<p class="lightbox-counter" aria-live="polite"><span data-lb-current>1</span> / <span data-lb-total>1</span></p>' +
          '<button type="button" class="lightbox-nav" data-lb-next aria-label="다음 사진">' +
            '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>' +
          '</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);

    var img = modal.querySelector('.lightbox-img');
    var caption = modal.querySelector('.lightbox-caption');
    var counterCur = modal.querySelector('[data-lb-current]');
    var counterTotal = modal.querySelector('[data-lb-total]');
    var closeBtn = modal.querySelector('.lightbox-close');
    var prevBtn = modal.querySelector('[data-lb-prev]');
    var nextBtn = modal.querySelector('[data-lb-next]');
    var current = 0;
    var lastFocus = null;
    /* 활성 탭 패널 안의 사진만 라이트박스 대상으로 삼는다 (hidden 패널 제외) */
    var visibleItems = items;
    function shownItems() {
      var list = items.filter(function (el) { return !el.closest('[hidden]'); });
      return list.length ? list : items;
    }

    function render(i) {
      current = (i + visibleItems.length) % visibleItems.length;
      var el = visibleItems[current];
      img.src = el.getAttribute('data-lightbox-src') || '';
      var innerImg = el.querySelector('img');
      img.alt = el.getAttribute('data-lightbox-alt') || (innerImg ? innerImg.alt : '');
      var cap = el.getAttribute('data-lightbox-caption') || '';
      caption.textContent = cap;
      caption.hidden = !cap;
      counterCur.textContent = String(current + 1);
      counterTotal.textContent = String(visibleItems.length);
      modal.classList.toggle('lightbox-zoom', el.getAttribute('data-lightbox-zoom') === 'true');
      modal.classList.remove('is-zoomed');
    }

    function open(i) {
      lastFocus = document.activeElement;
      render(i);
      modal.hidden = false;
      document.body.classList.add('no-scroll');
      setLightboxOpen(true);
      closeBtn.focus();
    }

    function close() {
      modal.hidden = true;
      modal.classList.remove('is-zoomed');
      document.body.classList.remove('no-scroll');
      img.removeAttribute('src');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
      setLightboxOpen(false);
    }

    img.addEventListener('click', function () {
      if (!modal.classList.contains('lightbox-zoom')) return;
      modal.classList.toggle('is-zoomed');
    });

    items.forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        visibleItems = shownItems();
        open(visibleItems.indexOf(el));
      });
    });
    Array.prototype.forEach.call(modal.querySelectorAll('[data-lb-close]'), function (b) {
      b.addEventListener('click', close);
    });
    prevBtn.addEventListener('click', function () { render(current - 1); });
    nextBtn.addEventListener('click', function () { render(current + 1); });

    document.addEventListener('keydown', function (e) {
      if (modal.hidden) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'ArrowLeft') {
        render(current - 1);
      } else if (e.key === 'ArrowRight') {
        render(current + 1);
      } else if (e.key === 'Tab') {
        var focusables = modal.querySelectorAll('button');
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
  })();

  /* ---------- 5. Jump pills (top80) ---------- */
  var jumpNav = document.querySelector('[data-jump-nav]');
  if (jumpNav) {
    var jumpLinks = Array.prototype.slice.call(jumpNav.querySelectorAll('a[href^="#"]'));
    var jumpTargets = jumpLinks.map(function (a) {
      return { link: a, el: document.getElementById(a.getAttribute('href').slice(1)) };
    }).filter(function (t) { return t.el; });
    if (jumpTargets.length) {
      var setJumpCurrent = function () {
        var y = window.scrollY + 170;
        var currentTarget = jumpTargets[0];
        jumpTargets.forEach(function (t) {
          if (t.el.getBoundingClientRect().top + window.scrollY <= y) currentTarget = t;
        });
        /* 맨 아래에 닿으면 마지막 품종군을 표시 */
        var docEl = document.documentElement;
        if (window.innerHeight + window.scrollY >= docEl.scrollHeight - 4) {
          currentTarget = jumpTargets[jumpTargets.length - 1];
        }
        jumpTargets.forEach(function (t) {
          if (t === currentTarget) t.link.setAttribute('aria-current', 'true');
          else t.link.removeAttribute('aria-current');
        });
      };
      var jumpTicking = false;
      window.addEventListener('scroll', function () {
        if (jumpTicking) return;
        jumpTicking = true;
        window.requestAnimationFrame(function () {
          jumpTicking = false;
          setJumpCurrent();
        });
      }, { passive: true });
      setJumpCurrent();
    }
  }

  /* ---------- 7. Opinion archive filters (opinion.html) ---------- */
  var opAuthorView = document.querySelector('[data-opinion-author-view]');
  if (opAuthorView) {
    var opCards = Array.prototype.slice.call(document.querySelectorAll('.op-card'));
    opCards.forEach(function (c) { c._opHome = c.parentElement; });
    var opLatestView = document.querySelector('[data-opinion-latest-view]');
    var opAuthorBlocks = Array.prototype.slice.call(document.querySelectorAll('.op-author-block'));
    var opMediaButtons = Array.prototype.slice.call(document.querySelectorAll('[data-media-filter]'));
    var opAuthorSelect = document.querySelector('[data-author-filter]');
    var opSearch = document.querySelector('[data-opinion-search]');
    var opViewButtons = Array.prototype.slice.call(document.querySelectorAll('[data-view]'));
    var opCount = document.querySelector('[data-opinion-count]');
    var opEmpty = document.querySelector('[data-opinion-empty]');
    var opReset = document.querySelector('[data-opinion-reset]');
    var opState = { media: 'all', author: 'all', query: '', view: 'author' };

    var opNorm = function (s) { return (s || '').toLowerCase().replace(/\s+/g, ' ').trim(); };
    opCards.forEach(function (c) { c._opSearch = opNorm(c.getAttribute('data-search')); });
    var opSortedCards = opCards.slice().sort(function (a, b) {
      var ka = a.getAttribute('data-sort') || '';
      var kb = b.getAttribute('data-sort') || '';
      if (ka === kb) return 0;
      return ka < kb ? 1 : -1;
    });

    var opApplyView = function () {
      if (!opLatestView) return;
      if (opState.view === 'latest') {
        opSortedCards.forEach(function (c) { opLatestView.appendChild(c); });
        opAuthorView.hidden = true;
        opLatestView.hidden = false;
      } else {
        opCards.forEach(function (c) { c._opHome.appendChild(c); });
        opAuthorView.hidden = false;
        opLatestView.hidden = true;
      }
    };

    var opApplyFilter = function () {
      var q = opNorm(opState.query);
      var visible = 0;
      opCards.forEach(function (c) {
        var ok = (opState.media === 'all' || c.getAttribute('data-media') === opState.media) &&
          (opState.author === 'all' || c.getAttribute('data-author') === opState.author) &&
          (!q || c._opSearch.indexOf(q) !== -1);
        c.hidden = !ok;
        if (ok) visible += 1;
      });
      if (opState.view === 'author') {
        opAuthorBlocks.forEach(function (block) {
          var any = false;
          Array.prototype.forEach.call(block.querySelectorAll('.op-card'), function (c) {
            if (!c.hidden) any = true;
          });
          block.hidden = !any;
        });
      }
      if (opCount) opCount.textContent = '현재 ' + visible + '건 표시';
      if (opEmpty) opEmpty.hidden = visible !== 0;
      if (opReset) {
        var active = opState.media !== 'all' || opState.author !== 'all' || q !== '' || opState.view !== 'author';
        opReset.hidden = !active;
      }
    };

    opMediaButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        opState.media = btn.getAttribute('data-media-filter');
        opMediaButtons.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
        opApplyFilter();
      });
    });
    if (opAuthorSelect) {
      opAuthorSelect.addEventListener('change', function () {
        opState.author = opAuthorSelect.value;
        opApplyFilter();
      });
    }
    if (opSearch) {
      opSearch.addEventListener('input', function () {
        opState.query = opSearch.value;
        opApplyFilter();
      });
    }
    opViewButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        opState.view = btn.getAttribute('data-view');
        opViewButtons.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
        opApplyView();
        opApplyFilter();
      });
    });
    if (opReset) {
      opReset.addEventListener('click', function () {
        opState.media = 'all';
        opState.author = 'all';
        opState.query = '';
        opState.view = 'author';
        opMediaButtons.forEach(function (b) {
          b.setAttribute('aria-pressed', b.getAttribute('data-media-filter') === 'all' ? 'true' : 'false');
        });
        if (opAuthorSelect) opAuthorSelect.value = 'all';
        if (opSearch) opSearch.value = '';
        opViewButtons.forEach(function (b) {
          b.setAttribute('aria-pressed', b.getAttribute('data-view') === 'author' ? 'true' : 'false');
        });
        opApplyView();
        opApplyFilter();
      });
    }
    opApplyView();
    opApplyFilter();
  }

  /* ---------- 8. PR Center filter tabs (pr.html) ---------- */
  var prRoot = document.querySelector('[data-pr-tabs]');
  if (prRoot) {
    var prTabs = Array.prototype.slice.call(prRoot.querySelectorAll('[data-pr-filter]'));
    var prSections = Array.prototype.slice.call(document.querySelectorAll('.pr-block[data-pr-section]'));
    var prFilters = ['all', 'videos', 'news', 'materials'];

    var prApply = function (filter, updateHash) {
      if (prFilters.indexOf(filter) === -1) filter = 'all';
      prTabs.forEach(function (t) {
        var on = t.getAttribute('data-pr-filter') === filter;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
      });
      prSections.forEach(function (sec) {
        sec.hidden = filter !== 'all' && sec.getAttribute('data-pr-section') !== filter;
      });
      if (updateHash && window.history && history.replaceState) {
        try {
          history.replaceState(null, '', filter === 'all' ? location.pathname + location.search : '#' + filter);
        } catch (err) {
          /* file:// 등에서 실패해도 무시 */
        }
      }
    };

    var prScrollToSection = function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      window.requestAnimationFrame(function () {
        el.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
      });
    };

    prTabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () {
        prApply(tab.getAttribute('data-pr-filter'), true);
      });
      tab.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = prTabs[(i + 1) % prTabs.length];
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = prTabs[(i - 1 + prTabs.length) % prTabs.length];
        else if (e.key === 'Home') next = prTabs[0];
        else if (e.key === 'End') next = prTabs[prTabs.length - 1];
        if (next) {
          e.preventDefault();
          prApply(next.getAttribute('data-pr-filter'), true);
          next.focus();
        }
      });
    });

    var prFromHash = function () {
      var h = decodeURIComponent(location.hash.replace(/^#/, ''));
      if (h === 'videos' || h === 'news' || h === 'materials') {
        prApply(h, false);
        prScrollToSection(h);
      } else if (!h) {
        prApply('all', false);
      }
    };
    prFromHash();
    window.addEventListener('hashchange', prFromHash);
  }

  /* ---------- 9. Resource library filter (resources.html) ---------- */
  var resRoot = document.querySelector('[data-res-filter-root]');
  if (resRoot) {
    var resButtons = Array.prototype.slice.call(resRoot.querySelectorAll('[data-res-filter]'));
    var resCards = Array.prototype.slice.call(document.querySelectorAll('[data-res-card]'));
    var resCount = document.querySelector('[data-res-count]');
    var resEmpty = document.querySelector('[data-res-empty]');

    var resApply = function (filter) {
      var visible = 0;
      resButtons.forEach(function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-res-filter') === filter ? 'true' : 'false');
      });
      resCards.forEach(function (c) {
        var cats = (c.getAttribute('data-res-cat') || '').split(/\s+/);
        var show = filter === 'all' || cats.indexOf(filter) !== -1;
        c.hidden = !show;
        if (show) visible += 1;
      });
      if (resCount) resCount.textContent = '자료 ' + visible + '건';
      if (resEmpty) resEmpty.hidden = visible !== 0;
    };

    resButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        resApply(btn.getAttribute('data-res-filter'));
      });
    });
    resApply('all');
  }

  /* ---------- 6. Back to top ---------- */
  var toTop = document.querySelector('.to-top');
  if (toTop) {
    var updateTop = function () {
      toTop.hidden = window.scrollY < 600;
    };
    updateTop();
    window.addEventListener('scroll', updateTop, { passive: true });
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    });
  }
})();
