/* ==========================================================================
   Waide Mobility — homepage behaviour
   Mobile navigation, Mapping menu, service finder, sticky header and
   reduced-motion-aware reveal. No dependencies.
   ========================================================================== */
(function () {
  "use strict";

  var doc = document;
  var reduceMotion = window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

  var hero = doc.querySelector(".wm-hero");
  if (hero && (!reduceMotion || !reduceMotion.matches)) {
    var startHeroMotion = function () {
      hero.classList.add("wm-motion-ready");
    };
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(startHeroMotion);
    } else {
      startHeroMotion();
    }
  }

  /* ---------------------------------------------------------------- header */

  var header = doc.getElementById("wm-header");

  if (header) {
    var onScroll = function () {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* --------------------------------------------------------- mobile menu */

  var nav = doc.getElementById("wm-primary-nav");
  var menuBtn = doc.querySelector(".wm-menu-btn");

  function setMobileMenu(open) {
    if (!nav || !menuBtn) return;
    nav.classList.toggle("is-open", open);
    menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    menuBtn.setAttribute(
      "aria-label",
      open ? "Close navigation menu" : "Open navigation menu"
    );
    doc.body.classList.toggle("wm-nav-open", open);
  }

  if (nav && menuBtn) {
    menuBtn.addEventListener("click", function () {
      setMobileMenu(menuBtn.getAttribute("aria-expanded") !== "true");
    });

    nav.addEventListener("click", function (event) {
      var target = event.target;
      if (target && target.closest && target.closest("a")) {
        setMobileMenu(false);
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 980) setMobileMenu(false);
    });
  }

  /* -------------------------------------------------------- mapping menu */

  var mappingItem = doc.querySelector(".wm-has-menu");
  var mappingTrigger = doc.querySelector(".wm-menu-trigger");
  var mappingMenu = doc.getElementById("wm-mapping-menu");

  function setMappingMenu(open) {
    if (!mappingItem || !mappingTrigger) return;
    mappingItem.classList.toggle("is-open", open);
    mappingTrigger.setAttribute("aria-expanded", open ? "true" : "false");
  }

  if (mappingItem && mappingTrigger) {
    mappingTrigger.addEventListener("click", function (event) {
      event.preventDefault();
      setMappingMenu(mappingTrigger.getAttribute("aria-expanded") !== "true");
    });

    mappingItem.addEventListener("focusout", function (event) {
      var next = event.relatedTarget;
      if (next && mappingItem.contains(next)) return;
      setMappingMenu(false);
    });

    if (mappingMenu) {
      mappingMenu.addEventListener("click", function (event) {
        var target = event.target;
        if (target && target.closest && target.closest("a")) {
          setMappingMenu(false);
        }
      });
    }
  }

  /* ------------------------------------------------- global escape/outside */

  doc.addEventListener("click", function (event) {
    var target = event.target;
    if (!target || !target.closest) return;

    if (mappingItem && !target.closest(".wm-has-menu")) {
      setMappingMenu(false);
    }
    if (
      nav &&
      menuBtn &&
      nav.classList.contains("is-open") &&
      !target.closest("#wm-primary-nav") &&
      !target.closest(".wm-menu-btn")
    ) {
      setMobileMenu(false);
    }
  });

  doc.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;

    if (mappingItem && mappingItem.classList.contains("is-open")) {
      setMappingMenu(false);
      if (mappingTrigger) mappingTrigger.focus();
      return;
    }

    if (nav && nav.classList.contains("is-open")) {
      setMobileMenu(false);
      if (menuBtn) menuBtn.focus();
    }
  });

  /* -------------------------------------------------------- service finder */

  var index = [
    {
      title: "Indoor maps & navigation",
      url: "interactive-indoor-mapping.html",
      desc: "Browser-based indoor maps with searchable places and walking directions.",
      keys: "indoor map indoor maps navigation wayfinding directions route browser qr multi-level floor",
    },
    {
      title: "Building & site mapping",
      url: "service-geospatial-engineering.html",
      desc: "Floor plans, site surveys and observed routes turned into structured spatial data.",
      keys: "building mapping site survey floor plan digitisation geospatial engineering geometry",
    },
    {
      title: "Accessible routes",
      url: "service-accessible-mobility.html",
      desc: "Step-free paths, lifts, ramps and accessibility information inside buildings.",
      keys: "accessible accessibility step-free wheelchair lift ramp disability route inclusive",
    },
    {
      title: "Spatial data & building records",
      url: "service-digital-twins.html",
      desc: "Points of interest, building records and updateable location datasets.",
      keys: "spatial data records digital twin dataset points of interest poi building information",
    },
    {
      title: "Web maps & tools",
      url: "service-gis-platforms.html",
      desc: "Browser-based map interfaces and geospatial tools for building information.",
      keys: "web map gis platform tools software interface geospatial",
    },
    {
      title: "Mapping advisory",
      url: "service-technical-advisory.html",
      desc: "Technical guidance on indoor mapping scope, data and delivery.",
      keys: "advisory consultancy technical advice scope planning",
    },
    {
      title: "Novare Lekki Mall project",
      url: "project-novare-lekki.html",
      desc: "57 captures over 11 days, three mapped levels, 150+ stores and 1,000+ parking bays.",
      keys: "novare lekki mall lagos shopping retail project shoprite parking bays case study",
    },
    {
      title: "All projects",
      url: "projects.html",
      desc: "Mapping work across retail, healthcare, transport and campus environments.",
      keys: "projects portfolio work case studies clients venues",
    },
    {
      title: "Hospitals & healthcare",
      url: "contact.html",
      desc: "Indoor maps and accessible routes for hospitals and healthcare facilities.",
      keys: "hospital healthcare clinic medical health facility patient",
    },
    {
      title: "Airports & transport",
      url: "contact.html",
      desc: "Wayfinding for airports, stations and transport facilities.",
      keys: "airport transport station terminal travel",
    },
    {
      title: "Campuses & universities",
      url: "contact.html",
      desc: "Multi-building campus maps and accessible routes for education estates.",
      keys: "campus university school college education",
    },
    {
      title: "Technology platform",
      url: "platform.html",
      desc: "How Waide builds, hosts and hands over indoor mapping data.",
      keys: "platform technology hosting handover data stack",
    },
    {
      title: "Accessible wayfinding insight",
      url: "insight-accessible-wayfinding.html",
      desc: "Why step-free routes and screen-reader directions must be planned first.",
      keys: "accessible wayfinding insight article accessibility screen reader",
    },
    {
      title: "Indoor spatial data model",
      url: "insight-indoor-spatial-data-model.html",
      desc: "What a building map needs to guide visitors between floors and rooms.",
      keys: "spatial data model insight floors rooms lifts levels article",
    },
    {
      title: "JOSM building digitisation",
      url: "insight-josm-building-digitisation.html",
      desc: "How floor plans and site checks become a building map in JOSM.",
      keys: "josm digitisation openstreetmap mapping process article",
    },
    {
      title: "Procurement & partnerships",
      url: "procurement.html",
      desc: "Work with Waide on institutional, commercial and public-sector projects.",
      keys: "procurement partnership tender supplier public sector institutional",
    },
    {
      title: "About Waide Mobility",
      url: "about.html",
      desc: "The team and purpose behind Waide Mobility.",
      keys: "about company team lagos nigeria founder",
    },
    {
      title: "Contact",
      url: "contact.html",
      desc: "Tell us about the building, site size and what visitors need to find.",
      keys: "contact enquiry quote talk email phone",
    },
  ];

  var form = doc.getElementById("wm-service-search");
  var input = doc.getElementById("wm-search-input");
  var results = doc.getElementById("wm-search-results");

  if (form && input && results) {
    var activeIndex = -1;
    var current = [];
    var timer = null;

    function escapeHtml(value) {
      return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function search(term) {
      var q = term.trim().toLowerCase();
      if (!q) return [];
      var words = q.split(/\s+/).filter(Boolean);

      return index
        .map(function (item) {
          var haystack = (item.title + " " + item.desc + " " + item.keys).toLowerCase();
          var score = 0;
          for (var i = 0; i < words.length; i += 1) {
            var word = words[i];
            if (item.title.toLowerCase().indexOf(word) !== -1) score += 6;
            if (item.keys.toLowerCase().indexOf(word) !== -1) score += 3;
            if (haystack.indexOf(word) !== -1) score += 1;
          }
          return { item: item, score: score };
        })
        .filter(function (entry) {
          return entry.score > 0;
        })
        .sort(function (a, b) {
          return b.score - a.score;
        })
        .slice(0, 6)
        .map(function (entry) {
          return entry.item;
        });
    }

    function closeResults() {
      results.classList.remove("is-open");
      results.innerHTML = "";
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      activeIndex = -1;
      current = [];
    }

    function highlight(indexToSet) {
      var links = results.querySelectorAll(".wm-search-result");
      if (!links.length) return;
      activeIndex = (indexToSet + links.length) % links.length;
      for (var i = 0; i < links.length; i += 1) {
        links[i].classList.toggle("is-active", i === activeIndex);
        links[i].setAttribute("aria-selected", i === activeIndex ? "true" : "false");
      }
      input.setAttribute("aria-activedescendant", links[activeIndex].id);
      links[activeIndex].scrollIntoView({ block: "nearest" });
    }

    function render(items) {
      current = items;
      activeIndex = -1;
      input.removeAttribute("aria-activedescendant");

      if (!items.length) {
        results.innerHTML =
          '<p class="wm-search-empty">No matching page. Try &ldquo;indoor map&rdquo;, &ldquo;accessible route&rdquo; or <a href="contact.html">tell us what you need</a>.</p>';
        results.classList.add("is-open");
        input.setAttribute("aria-expanded", "true");
        return;
      }

      var html = items
        .map(function (item, i) {
          return (
            '<a class="wm-search-result" role="option" aria-selected="false" id="wm-result-' +
            i +
            '" href="' +
            escapeHtml(item.url) +
            '"><strong>' +
            escapeHtml(item.title) +
            "</strong><span>" +
            escapeHtml(item.desc) +
            "</span></a>"
          );
        })
        .join("");

      results.innerHTML = html;
      results.classList.add("is-open");
      input.setAttribute("aria-expanded", "true");
    }

    function runSearch() {
      var items = search(input.value);
      if (!input.value.trim()) {
        closeResults();
        return;
      }
      render(items);
    }

    input.addEventListener("input", function () {
      window.clearTimeout(timer);
      timer = window.setTimeout(runSearch, 120);
    });

    input.addEventListener("focus", function () {
      if (input.value.trim() && results.innerHTML) {
        results.classList.add("is-open");
        input.setAttribute("aria-expanded", "true");
      }
    });

    input.addEventListener("keydown", function (event) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        if (!results.classList.contains("is-open")) runSearch();
        if (current.length) highlight(activeIndex + 1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        if (current.length) highlight(activeIndex - 1);
      } else if (event.key === "Enter") {
        if (activeIndex > -1 && current[activeIndex]) {
          event.preventDefault();
          window.location.href = current[activeIndex].url;
        } else if (current.length === 1) {
          event.preventDefault();
          window.location.href = current[0].url;
        }
      } else if (event.key === "Escape") {
        closeResults();
      }
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var items = search(input.value);
      if (items.length) {
        window.location.href = items[0].url;
      } else if (input.value.trim()) {
        render([]);
      } else {
        input.focus();
      }
    });

    doc.addEventListener("click", function (event) {
      var target = event.target;
      if (target && target.closest && !target.closest(".wm-search")) {
        closeResults();
      }
    });

    form.addEventListener("focusout", function (event) {
      if (!form.contains(event.relatedTarget)) {
        window.setTimeout(closeResults, 120);
      }
    });
  }

  /* ------------------------------------------------------ homepage videos */

  Array.prototype.forEach.call(doc.querySelectorAll("[data-video-frame]"), function (frame) {
    var poster = frame.querySelector("[data-video-poster]");
    if (!poster) return;

    poster.addEventListener("click", function (event) {
      var provider = poster.getAttribute("data-video-provider") || "youtube";
      var embedUrl = "";

      if (provider === "youtube") {
        var videoId = poster.getAttribute("data-video-id");
        if (!/^[A-Za-z0-9_-]{11}$/.test(videoId || "")) return;
        embedUrl = "https://www.youtube-nocookie.com/embed/" + videoId + "?autoplay=1&rel=0&vq=hd720";
      } else if (provider === "linkedin") {
        var embedValue = poster.getAttribute("data-video-embed-url");
        try {
          var parsedUrl = new URL(embedValue);
          if (
            parsedUrl.protocol !== "https:" ||
            parsedUrl.hostname !== "www.linkedin.com" ||
            !/^\/embed\/feed\/update\/urn:li:ugcPost:\d+$/.test(parsedUrl.pathname)
          ) return;
          embedUrl = parsedUrl.href;
        } catch (error) {
          return;
        }
      } else {
        return;
      }

      event.preventDefault();
      var player = doc.createElement("iframe");
      player.src = embedUrl;
      player.title = poster.getAttribute("data-video-title") || "Waide Mobility video";
      player.loading = "eager";
      player.referrerPolicy = "strict-origin-when-cross-origin";
      player.allow = "autoplay; encrypted-media; picture-in-picture";
      player.allowFullscreen = true;
      frame.replaceChildren(player);
      player.focus();
    });
  });

  /* --------------------------------------------------------------- reveal */

  var revealItems = doc.querySelectorAll("[data-reveal]");

  if (revealItems.length) {
    if (!reduceMotion || !reduceMotion.matches) {
      for (var r = 0; r < revealItems.length; r += 1) {
        revealItems[r].classList.add("wm-reveal");
      }
    }

    if ("IntersectionObserver" in window) {
      var observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
      );

      for (var i = 0; i < revealItems.length; i += 1) {
        observer.observe(revealItems[i]);
      }
    } else {
      for (var j = 0; j < revealItems.length; j += 1) {
        revealItems[j].classList.add("is-visible");
      }
    }
  }

  if (reduceMotion && reduceMotion.addEventListener) {
    reduceMotion.addEventListener("change", function (event) {
      if (event.matches) {
        for (var k = 0; k < revealItems.length; k += 1) {
          revealItems[k].classList.add("is-visible");
        }
      }
    });
  }
})();
