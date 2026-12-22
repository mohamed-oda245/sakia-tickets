/* =========================================================================
   seats3d.js — قاعة النهر (ساقية الصاوي) بمنظور ثلاثي الأبعاد
   Built from the organizer's own River Hall technical plan:
     - 650 seats (Level A), standing Level B
     - stage 12m wide x 6m deep x 1m high, 1.8m apron, backdrop 12 x 5.2m
     - open hall on the Nile side, low walls ~2.4m, roof fans, F&B at the back
   Row/seat layout and floor finish are our approximation (labelled on page).
   Units are metres so the seat view can report honest distance and angle.
   ========================================================================= */
(function () {
  'use strict';

  var HALL = {
    halfWidth: 10,        // 20m across
    stageW: 12, stageD: 6, stageH: 1, apron: 1.8, backdropH: 5.2,
    rowStartZ: 3.0, rowPitch: 0.85, rows: 26,
    seatPitch: 0.56, perRow: 25, aisle: 1.15,
    backZ: 26, roofY: 7.2, wallH: 2.6
  };

  var COL = {
    floor: 0x24262a, floorHi: 0x2e3136,
    wall: 0x3b3733, wallDark: 0x2a2724,
    stage: 0x6b4f36, stageSide: 0x3a2b1f,
    backdrop: 0x14161a,
    seatFree: 0x1b1f22, seatSold: 0x2c2721, seatSel: 0x12b981,
    truss: 0x1d1f22,
    sky: 0x070a10
  };

  function texNoise(base, spread, size) {
    var c = document.createElement('canvas');
    c.width = c.height = size || 256;
    var g = c.getContext('2d');
    var img = g.createImageData(c.width, c.height);
    var b = parseInt(base.slice(1), 16), r0 = (b >> 16) & 255, g0 = (b >> 8) & 255, b0 = b & 255;
    for (var i = 0; i < img.data.length; i += 4) {
      var n = (Math.random() - 0.5) * spread;
      img.data[i] = Math.max(0, Math.min(255, r0 + n));
      img.data[i + 1] = Math.max(0, Math.min(255, g0 + n));
      img.data[i + 2] = Math.max(0, Math.min(255, b0 + n));
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  function labelSprite(text, size, color) {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    var g = c.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    g.font = 'bold 84px ui-sans-serif, system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color || 'rgba(228,236,240,.85)';
    g.fillText(text, 64, 68);
    var tex = new THREE.CanvasTexture(c);
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    var s = new THREE.Sprite(mat);
    s.scale.set(size, size, 1);
    return s;
  }

  function build(opts) {
    var sold = {};
    (opts.sold || []).forEach(function (s) { sold[s] = true; });

    var canvas = opts.canvas;
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false });
    var dprCap = (window.innerWidth <= 520) ? 1.75 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(COL.sky);
    scene.fog = new THREE.Fog(COL.sky, 30, 90);

    /* image-based lighting: a small procedural room probe (free, no HDRI download)
       so metal, lacquer and upholstery pick up real specular response instead of flat fills */
    (function () {
      var c = document.createElement('canvas'); c.width = 512; c.height = 256;
      var g = c.getContext('2d');
      var sky = g.createLinearGradient(0, 0, 0, 256);
      sky.addColorStop(0, '#05070a'); sky.addColorStop(0.55, '#090d12'); sky.addColorStop(1, '#040507');
      g.fillStyle = sky; g.fillRect(0, 0, 512, 256);
      // warm stage wash to the north
      var warm = g.createRadialGradient(256, 150, 6, 256, 150, 150);
      warm.addColorStop(0, 'rgba(255,196,138,.55)');
      warm.addColorStop(0.45, 'rgba(214,142,86,.14)');
      warm.addColorStop(1, 'rgba(214,142,86,0)');
      g.fillStyle = warm; g.fillRect(90, 20, 340, 236);
      // cool night spill from the Nile side
      var cool = g.createRadialGradient(40, 120, 4, 40, 120, 120);
      cool.addColorStop(0, 'rgba(120,168,208,.28)'); cool.addColorStop(1, 'rgba(120,168,208,0)');
      g.fillStyle = cool; g.fillRect(0, 0, 220, 256);
      // a couple of practical sources
      g.fillStyle = 'rgba(255,226,190,.9)';
      g.beginPath(); g.arc(360, 60, 7, 0, 6.3); g.fill();
      g.beginPath(); g.arc(150, 48, 5, 0, 6.3); g.fill();
      var tex = new THREE.CanvasTexture(c);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      try {
        var pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        var rt = pmrem.fromEquirectangular(tex);
        scene.environment = rt.texture;
        tex.dispose();
        pmrem.dispose();
      } catch (e) { /* older GPU: fall back to the analytic lights only */ }
    })();

    var camera = new THREE.PerspectiveCamera(46, 1, 0.1, 260);

    /* ------------------------------ lights ------------------------------ */
    var hemi = new THREE.HemisphereLight(0x22303c, 0x120f0c, 0.38);
    scene.add(hemi);
    scene.add(new THREE.AmbientLight(0x1d2329, 0.18));
    var top = new THREE.DirectionalLight(0xa9bccc, 0.4);
    top.position.set(-6, 14, 16);
    scene.add(top);

    var key = new THREE.SpotLight(0xffd2a0, 1.35, 55, Math.PI / 5.6, 0.72, 1.3);
    key.position.set(0, 6.2, -0.5);
    key.target.position.set(0, 1.05, -1.2);
    key.castShadow = true;
    key.shadow.mapSize.width = 1024; key.shadow.mapSize.height = 1024;
    key.shadow.camera.near = 2; key.shadow.camera.far = 26;
    key.shadow.bias = -0.0012;
    scene.add(key); scene.add(key.target);

    var fillL = new THREE.SpotLight(0x9ecbff, 0.55, 44, Math.PI / 4, 0.75, 1.5);
    fillL.position.set(-7.5, 6.4, 5.5); fillL.target.position.set(-3, 1, 0);
    scene.add(fillL); scene.add(fillL.target);
    var fillR = new THREE.SpotLight(0x9ecbff, 0.55, 44, Math.PI / 4, 0.75, 1.5);
    fillR.position.set(7.5, 6.4, 5.5); fillR.target.position.set(3, 1, 0);
    scene.add(fillR); scene.add(fillR.target);

    var warmRow = new THREE.PointLight(0xffc78a, 0.4, 30, 1.7);
    warmRow.position.set(0, 5.4, 13);
    scene.add(warmRow);
    var nile = new THREE.PointLight(0x6fa8d8, 0.3, 38, 1.7);
    nile.position.set(-13, 4.5, 12);
    scene.add(nile);
    var spill = new THREE.PointLight(0xffb877, 0.28, 30, 1.6);
    spill.position.set(0, 2.2, 3.4);
    scene.add(spill);
    // house lights at quarter, three cans down the room
    [7, 13, 19].forEach(function (hz) {
      var hl = new THREE.PointLight(0xffe0bb, 0.16, 20, 1.8);
      hl.position.set(0, 5.6, hz);
      scene.add(hl);
    });

    /* ------------------------------- floor ------------------------------ */
    var floorTex = texNoise('#24262a', 16, 256);
    floorTex.repeat.set(10, 14);
    var floorMat = new THREE.MeshStandardMaterial({ map: floorTex, color: COL.floor, roughness: 0.78, metalness: 0.06 });
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 36), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 10);
    floor.receiveShadow = true;
    scene.add(floor);

    /* ------------------------------- stage ------------------------------ */
    var deckTex = (function () {
      var c = document.createElement('canvas'); c.width = 256; c.height = 256;
      var g = c.getContext('2d');
      g.fillStyle = '#7a5533'; g.fillRect(0, 0, 256, 256);
      for (var y = 0; y < 256; y += 32) {
        g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, y, 256, 1.5);
        for (var i = 0; i < 90; i++) {
          g.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.035) + ')';
          g.fillRect(Math.random() * 256, y + Math.random() * 32, 40, 0.6);
        }
      }
      var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2);
      return t;
    })();
    var stageMat = new THREE.MeshStandardMaterial({ map: deckTex, color: 0x6d4b31, roughness: 0.74, metalness: 0.03 });
    var stage = new THREE.Mesh(new THREE.BoxGeometry(HALL.stageW, HALL.stageH, HALL.stageD + HALL.apron), stageMat);
    stage.position.set(0, HALL.stageH / 2, -(HALL.stageD - HALL.apron) / 2);
    stage.castShadow = true; stage.receiveShadow = true;
    scene.add(stage);

    var riser = new THREE.Mesh(
      new THREE.BoxGeometry(HALL.stageW + 0.6, HALL.stageH, 0.18),
      new THREE.MeshStandardMaterial({ color: COL.stageSide, roughness: 0.9 })
    );
    riser.position.set(0, HALL.stageH / 2, 0.09);
    scene.add(riser);

    // printed scenic backdrop, black masking legs and the organizer's red banner panel:
    // the arrangement visible in photos of River Hall concerts
    var muralTex = (function () {
      var c = document.createElement('canvas'); c.width = 1024; c.height = 440;
      var g = c.getContext('2d');
      var sky = g.createLinearGradient(0, 0, 0, 440);
      sky.addColorStop(0, '#0d2438'); sky.addColorStop(0.5, '#1c4a63'); sky.addColorStop(1, '#2d6a78');
      g.fillStyle = sky; g.fillRect(0, 0, 1024, 440);
      var moon = g.createRadialGradient(760, 120, 8, 760, 120, 130);
      moon.addColorStop(0, 'rgba(255,246,214,.85)'); moon.addColorStop(0.25, 'rgba(214,232,236,.28)');
      moon.addColorStop(1, 'rgba(214,232,236,0)');
      g.fillStyle = moon; g.fillRect(540, 0, 440, 330);
      g.fillStyle = 'rgba(246,250,240,.9)';
      g.beginPath(); g.arc(760, 120, 26, 0, 6.3); g.fill();
      g.strokeStyle = 'rgba(190,222,230,.35)'; g.lineWidth = 3;
      for (var w = 0; w < 7; w++) {
        g.beginPath();
        for (var x = 0; x <= 1024; x += 16) {
          var y = 250 + w * 16 + Math.sin((x / 1024) * 6.2 + w) * 7;
          x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
        }
        g.stroke();
      }
      g.fillStyle = 'rgba(10,26,34,.55)'; g.fillRect(0, 372, 1024, 68);
      g.fillStyle = 'rgba(228,240,238,.5)';
      g.font = '600 26px ui-sans-serif, system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText('قاعة النهر', 512, 414);
      // printed-cloth grain and a soft vignette: a real backdrop is not a flat gradient
      for (var i = 0; i < 26000; i++) {
        g.fillStyle = 'rgba(' + (Math.random() > 0.5 ? '255,255,255,' : '0,0,0,') + (Math.random() * 0.05) + ')';
        g.fillRect(Math.random() * 1024, Math.random() * 440, 2, 2);
      }
      var vig = g.createRadialGradient(512, 220, 120, 512, 220, 620);
      vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,.55)');
      g.fillStyle = vig; g.fillRect(0, 0, 1024, 440);
      var t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
    })();
    var backdrop = new THREE.Mesh(
      new THREE.BoxGeometry(HALL.stageW, HALL.backdropH, 0.25),
      new THREE.MeshStandardMaterial({ map: muralTex, roughness: 0.92 })
    );
    backdrop.position.set(0, HALL.stageH + HALL.backdropH / 2, -HALL.stageD);
    scene.add(backdrop);
    var maskMat = new THREE.MeshStandardMaterial({ color: 0x0a0b0d, roughness: 0.98 });
    [-1, 1].forEach(function (sd) {
      var leg = new THREE.Mesh(new THREE.BoxGeometry(1.9, HALL.backdropH + 0.4, 0.3), maskMat);
      leg.position.set(sd * 6.1, HALL.stageH + HALL.backdropH / 2, -HALL.stageD + 0.3);
      scene.add(leg);
    });
    var banner = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 1.5),
      new THREE.MeshStandardMaterial({ color: 0x8f1c19, roughness: 0.9, emissive: 0x1d0402, emissiveIntensity: 0.35 })
    );
    banner.position.set(5.1, HALL.stageH + 2.5, -HALL.stageD + 0.55);
    banner.scale.set(0.85, 0.85, 1);
    scene.add(banner);

    // LED screen (rented 12m screen per the hall plan) — dark, faintly glowing
    var ledTex = (function () {
      var c = document.createElement('canvas'); c.width = 64; c.height = 32;
      var g = c.getContext('2d');
      var grd = g.createLinearGradient(0, 0, 0, 32);
      grd.addColorStop(0, '#1b2b3a'); grd.addColorStop(0.55, '#243544'); grd.addColorStop(1, '#3a2b1e');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 32);
      var r = g.createRadialGradient(32, 26, 2, 32, 26, 26);
      r.addColorStop(0, 'rgba(255,186,120,.55)'); r.addColorStop(1, 'rgba(255,186,120,0)');
      g.fillStyle = r; g.fillRect(0, 0, 64, 32);
      return new THREE.CanvasTexture(c);
    })();
    var led = new THREE.Mesh(
      new THREE.PlaneGeometry(9.2, 3.4),
      new THREE.MeshBasicMaterial({ map: ledTex })
    );
    led.position.set(0, HALL.stageH + 2.9, -HALL.stageD + 0.14);
    scene.add(led);

    // side wings + rear wall behind stage
    var wingMat = new THREE.MeshStandardMaterial({ color: 0x211e1b, roughness: 0.97 });
    [-1, 1].forEach(function (s) {
      var wing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.2, 6.4), wingMat);
      wing.position.set(s * 9.4, 3.1, -3);
      scene.add(wing);
    });

    /* ------------------------- walls, columns, Nile --------------------- */
    // painted brick, as the hall's side walls read in photographs
    var brickTex = (function () {
      var c = document.createElement('canvas'); c.width = 256; c.height = 256;
      var g = c.getContext('2d');
      g.fillStyle = '#2b2825'; g.fillRect(0, 0, 256, 256);
      var h = 16, w = 62;
      for (var row = 0; row * h < 256; row++) {
        var off = (row % 2) ? w / 2 : 0;
        for (var x = -w; x < 256 + w; x += w) {
          var shade = 22 + Math.random() * 16;
          g.fillStyle = 'rgb(' + Math.round(shade * 1.15) + ',' + Math.round(shade * 1.05) + ',' + Math.round(shade) + ')';
          g.fillRect(x + off + 1, row * h + 1, w - 2, h - 2);
        }
      }
      g.fillStyle = 'rgba(0,0,0,.22)';
      for (var i = 0; i < 900; i++) g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
      var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 2);
      return t;
    })();
    var wallMat = new THREE.MeshStandardMaterial({ map: brickTex, color: 0x4b4642, roughness: 0.98, metalness: 0.02 });
    wallMat.envMapIntensity = 0.5;
    var east = new THREE.Mesh(new THREE.BoxGeometry(0.4, HALL.wallH, 32), wallMat);
    east.position.set(HALL.halfWidth, HALL.wallH / 2, 10);
    scene.add(east);

    var backWall = new THREE.Mesh(new THREE.BoxGeometry(20.4, HALL.wallH, 0.4), wallMat);
    backWall.position.set(0, HALL.wallH / 2, HALL.backZ);
    scene.add(backWall);

    // Nile side: low wall + columns, open above (the hall overlooks the river)
    var westWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.05, 32), wallMat);
    westWall.position.set(-HALL.halfWidth, 0.52, 10);
    scene.add(westWall);
    for (var cz = -4; cz <= 24; cz += 4) {
      var col = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, HALL.roofY, 10), wallMat);
      col.position.set(-HALL.halfWidth, HALL.roofY / 2, cz);
      scene.add(col);
    }
    // dark water hint beyond the Nile wall
    var water = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 40),
      new THREE.MeshStandardMaterial({ color: 0x0b1520, roughness: 0.25, metalness: 0.5 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(-19, -0.4, 10);
    scene.add(water);

    /* -------------------------------- roof ------------------------------ */
    var roofGroup = new THREE.Group(); scene.add(roofGroup);
    var roof = new THREE.Mesh(
      new THREE.BoxGeometry(21, 0.25, 33),
      new THREE.MeshStandardMaterial({ color: 0x0f1114, roughness: 0.98 })
    );
    roof.position.set(0, HALL.roofY, 10);
    roofGroup.add(roof);

    var trussMat = new THREE.MeshStandardMaterial({ color: COL.truss, roughness: 0.6, metalness: 0.5 });
    for (var tz = -1; tz <= 23; tz += 4) {
      var truss = new THREE.Mesh(new THREE.BoxGeometry(20, 0.22, 0.22), trussMat);
      truss.position.set(0, HALL.roofY - 0.45, tz);
      roofGroup.add(truss);
    }
    // lighting bar over the stage with visible fixtures
    var bar = new THREE.Mesh(new THREE.BoxGeometry(11, 0.18, 0.18), trussMat);
    bar.position.set(0, 6.1, -0.6);
    scene.add(bar);
    var lampMat = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.5, metalness: 0.6 });
    var glowMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
    var flareTex = (function () {
      var c = document.createElement('canvas'); c.width = c.height = 64;
      var g = c.getContext('2d');
      var r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,236,206,.95)');
      r.addColorStop(0.35, 'rgba(255,208,150,.35)');
      r.addColorStop(1, 'rgba(255,200,140,0)');
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    for (var lx = -5; lx <= 5; lx += 1.25) {
      var lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.34, 8), lampMat);
      lamp.position.set(lx, 5.9, -0.6);
      lamp.rotation.x = 0.5;
      scene.add(lamp);
      var glow = new THREE.Mesh(new THREE.CircleGeometry(0.09, 8), glowMat);
      glow.position.set(lx, 5.72, -0.46);
      glow.rotation.x = -Math.PI / 2 + 0.5;
      scene.add(glow);
      var flare = new THREE.Sprite(new THREE.SpriteMaterial({
        map: flareTex, color: 0xffd9a8, transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, opacity: 0.55
      }));
      flare.scale.set(1.5, 1.5, 1);
      flare.position.set(lx, 5.82, -0.55);
      scene.add(flare);
    }
    // ceiling fans (the hall has them)
    for (var fx = -6; fx <= 6; fx += 6) {
      for (var fz = 4; fz <= 20; fz += 8) {
        var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 6), trussMat);
        stem.position.set(fx, HALL.roofY - 0.75, fz);
        roofGroup.add(stem);
        var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 10), lampMat);
        hub.position.set(fx, HALL.roofY - 1.0, fz);
        roofGroup.add(hub);
        for (var bl = 0; bl < 3; bl++) {
          var blade = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 0.22), lampMat);
          blade.position.set(fx + Math.cos(bl * 2.1) * 0.75, HALL.roofY - 1.02, fz + Math.sin(bl * 2.1) * 0.75);
          blade.rotation.y = -bl * 2.1;
          roofGroup.add(blade);
        }
      }
    }

    // black shade netting under the roof (the hall is roofed with mesh, not a solid ceiling)
    var netTex = (function () {
      var c = document.createElement('canvas'); c.width = 128; c.height = 128;
      var g = c.getContext('2d');
      g.clearRect(0, 0, 128, 128);
      g.strokeStyle = 'rgba(6,7,9,.85)'; g.lineWidth = 2.2;
      for (var i = 0; i <= 128; i += 16) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke();
        g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke();
      }
      var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(26, 34);
      return t;
    })();
    var net = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 33),
      new THREE.MeshStandardMaterial({ map: netTex, color: 0x0d0f12, transparent: true, roughness: 1, side: THREE.DoubleSide, depthWrite: false })
    );
    net.rotation.x = -Math.PI / 2;
    net.position.set(0, HALL.roofY - 0.2, 10);
    roofGroup.add(net);

    // standing gallery at the back, with a rail and a few silhouettes
    var railMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.7, metalness: 0.45 });
    var railTop = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 19, 8), railMat);
    railTop.rotation.z = Math.PI / 2;
    railTop.position.set(0, 2.35, HALL.backZ - 1.6);
    scene.add(railTop);
    for (var px = -9; px <= 9; px += 1.8) {
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 2.35, 6), railMat);
      post.position.set(px, 1.17, HALL.backZ - 1.6);
      scene.add(post);
    }
    var gallery = new THREE.Mesh(new THREE.BoxGeometry(19.4, 1.0, 1.5),
      new THREE.MeshStandardMaterial({ color: 0x232323, roughness: 0.95 }));
    gallery.position.set(0, 0.5, HALL.backZ - 0.75);
    scene.add(gallery);

    // F&B outlet at the back (yellow block on their plan)
    var fb = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 1.1, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x8a6a1f, roughness: 0.8 })
    );
    fb.position.set(6.4, 0.55, HALL.backZ - 1.2);
    scene.add(fb);

    var wedgeMat = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.85 });
    [-3.6, -1.2, 1.2, 3.6].forEach(function (wx) {
      var wedge = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.34, 0.5), wedgeMat);
      wedge.position.set(wx, HALL.stageH + 0.17, 1.35);
      wedge.rotation.x = -0.22;
      scene.add(wedge);
    });
    [-1, 1].forEach(function (sx) {
      var stack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.1, 0.7), wedgeMat);
      stack.position.set(sx * 6.4, HALL.stageH + 1.05, -1.4);
      scene.add(stack);
      var stack2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.7), wedgeMat);
      stack2.position.set(sx * 6.4, HALL.stageH + 2.65, -1.4);
      scene.add(stack2);
    });
    var riser2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x111417, roughness: 0.9 }));
    riser2.position.set(2.6, HALL.stageH + 0.17, -4.2);
    scene.add(riser2);
    var kit = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.42, 12),
      new THREE.MeshStandardMaterial({ color: 0x6b5a4a, roughness: 0.55, metalness: 0.25 }));
    kit.position.set(2.6, HALL.stageH + 0.55, -4.2);
    scene.add(kit);
    var piano = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x0d0f12, roughness: 0.42, metalness: 0.2 }));
    piano.position.set(-3.6, HALL.stageH + 0.5, -4.6);
    piano.rotation.y = 0.28;
    scene.add(piano);
    // stage front fascia and two steps at the side
    var fascia = new THREE.Mesh(new THREE.BoxGeometry(HALL.stageW, HALL.stageH, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x2a2019, roughness: 0.95 }));
    fascia.position.set(0, HALL.stageH / 2, 1.82);
    scene.add(fascia);
    [0, 1].forEach(function (k) {
      var st = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5 * (k + 1), 0.5),
        new THREE.MeshStandardMaterial({ color: 0x2a2019, roughness: 0.95 }));
      st.position.set(-7.2, 0.25 * (k + 1), 1.9 - k * 0.5);
      scene.add(st);
    });

    var figMat = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.95 });
    var torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.62, 0.22), figMat);
    torso.position.set(-0.4, HALL.stageH + 1.28, -2.6);
    scene.add(torso);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), figMat);
    head.position.set(-0.4, HALL.stageH + 1.68, -2.6);
    scene.add(head);
    var hips = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.9, 0.2), figMat);
    hips.position.set(-0.4, HALL.stageH + 0.55, -2.6);
    scene.add(hips);

    // mic stand centre stage
    var micPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6), wedgeMat);
    micPole.position.set(-0.4, HALL.stageH + 0.75, -2.6);
    scene.add(micPole);

    /* ------------------------------- seats ------------------------------ */
    var seatIndex = [];   // {id, x, z, i}
    var xStart = -((HALL.perRow * HALL.seatPitch + 2 * HALL.aisle) / 2) + HALL.seatPitch / 2;
    for (var r = 0; r < HALL.rows; r++) {
      var z = HALL.rowStartZ + r * HALL.rowPitch;
      var x = xStart;
      for (var n = 1; n <= HALL.perRow; n++) {
        var id = String.fromCharCode(65 + r) + n;
        seatIndex.push({ id: id, x: x, z: z, row: r });
        x += HALL.seatPitch;
        if (n === 8 || n === 17) x += HALL.aisle;
      }
    }

    var panGeo = new THREE.BoxGeometry(0.42, 0.1, 0.4);
    var backGeo = new THREE.BoxGeometry(0.42, 0.58, 0.09);
    var legGeo = new THREE.BoxGeometry(0.04, 0.42, 0.04);
    var seatMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0.03 });
    seatMat.envMapIntensity = 0.45;
    var legMat = new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.55, metalness: 0.55 });
    var pans = new THREE.InstancedMesh(panGeo, seatMat, seatIndex.length);
    var backs = new THREE.InstancedMesh(backGeo, seatMat.clone(), seatIndex.length);
    var legs = new THREE.InstancedMesh(legGeo, legMat, seatIndex.length * 2);
    pans.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    backs.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    legs.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    pans.castShadow = true; backs.castShadow = true;

    var m4 = new THREE.Matrix4();
    var q = new THREE.Quaternion();
    var cFree = new THREE.Color(COL.seatFree), cSold = new THREE.Color(COL.seatSold), cSel = new THREE.Color(COL.seatSel);
    var state = new Array(seatIndex.length);

    function paint(i, mode) {
      state[i] = mode;
      var c = mode === 'sel' ? cSel : (mode === 'sold' ? cSold : cFree);
      pans.setColorAt(i, c);
      backs.setColorAt(i, mode === 'sel' ? c.clone().multiplyScalar(0.85) : c.clone().multiplyScalar(0.9));
      pans.instanceColor.needsUpdate = true;
      backs.instanceColor.needsUpdate = true;
    }

    seatIndex.forEach(function (s, i) {
      q.setFromEuler(new THREE.Euler(0, 0, 0));
      m4.compose(new THREE.Vector3(s.x, 0.45, s.z), q, new THREE.Vector3(1, 1, 1));
      pans.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(s.x, 0.74, s.z + 0.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0, 0)), new THREE.Vector3(1, 1, 1));
      backs.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(s.x - 0.17, 0.21, s.z + 0.06), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
      legs.setMatrixAt(i * 2, m4);
      m4.compose(new THREE.Vector3(s.x + 0.17, 0.21, s.z + 0.06), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
      legs.setMatrixAt(i * 2 + 1, m4);
      paint(i, sold[s.id] ? 'sold' : 'free');
    });
    pans.instanceMatrix.needsUpdate = true;
    backs.instanceMatrix.needsUpdate = true;
    legs.instanceMatrix.needsUpdate = true;
    scene.add(pans); scene.add(backs); scene.add(legs);

    // contact shadow under each row: what stops chairs reading as floating blocks
    var contactTex = (function () {
      var c = document.createElement('canvas'); c.width = 16; c.height = 64;
      var g = c.getContext('2d');
      var grd = g.createLinearGradient(0, 0, 0, 64);
      grd.addColorStop(0, 'rgba(0,0,0,0)');
      grd.addColorStop(0.45, 'rgba(0,0,0,.55)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 16, 64);
      return new THREE.CanvasTexture(c);
    })();
    var contactMat = new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: 0.85 });
    for (var cr = 0; cr < HALL.rows; cr++) {
      var strip = new THREE.Mesh(new THREE.PlaneGeometry(19.4, 0.95), contactMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.012, HALL.rowStartZ + cr * HALL.rowPitch + 0.06);
      scene.add(strip);
    }
    var stageShadow = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 1.9), contactMat);
    stageShadow.rotation.x = -Math.PI / 2;
    stageShadow.position.set(0, 0.014, 2.5);
    scene.add(stageShadow);

    // row letters along the Nile-side aisle
    for (var lr = 0; lr < HALL.rows; lr++) {
      var lbl = labelSprite(String.fromCharCode(65 + lr), 0.58);
      lbl.position.set(-9.6, 0.42, HALL.rowStartZ + lr * HALL.rowPitch);
      scene.add(lbl);
    }

    /* ---------------------------- camera moves --------------------------- */
    var mode = 'hall';
    var orbit = { az: 0.22, el: 0.66, r: 24, target: new THREE.Vector3(0, 1.1, 7.0) };
    var lookYaw = 0, lookPitch = 0;
    var current = null;

    var camTarget = new THREE.Vector3(0, 1.0, 6.0);
    var glide = null;

    function orbitPose() {
      var ce = Math.cos(orbit.el);
      return {
        pos: new THREE.Vector3(
          orbit.target.x + Math.sin(orbit.az) * orbit.r * ce,
          orbit.target.y + Math.sin(orbit.el) * orbit.r,
          orbit.target.z + Math.cos(orbit.az) * orbit.r * ce),
        tgt: orbit.target.clone(),
        fov: 46
      };
    }
    function audiencePose() {
      return { pos: new THREE.Vector3(0, 5.2, HALL.backZ - 0.8), tgt: new THREE.Vector3(0, 1.7, -2.5), fov: 54 };
    }
    function seatPose(s) {
      return { pos: new THREE.Vector3(s.x, 1.24, s.z - 0.06), tgt: new THREE.Vector3(0, 1.62, -3.4), fov: 67 };
    }

    function applyPose(p) {
      camera.position.copy(p.pos);
      camTarget.copy(p.tgt);
      camera.fov = p.fov;
      camera.updateProjectionMatrix();
      camera.lookAt(camTarget);
    }

    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

    function flyTo(pose, ms) {
      if (!ms) { applyPose(pose); render(); return; }
      glide = {
        t0: (window.performance || Date).now(),
        ms: ms,
        p0: camera.position.clone(), p1: pose.pos.clone(),
        t0v: camTarget.clone(), t1v: pose.tgt.clone(),
        f0: camera.fov, f1: pose.fov
      };
      tick();
    }

    var ticking = false;
    function tick() {
      if (!glide) { ticking = false; return; }
      if (!ticking) ticking = true;
      var now = (window.performance || Date).now();
      var k = Math.min(1, (now - glide.t0) / glide.ms);
      var e = ease(k);
      camera.position.lerpVectors(glide.p0, glide.p1, e);
      camTarget.lerpVectors(glide.t0v, glide.t1v, e);
      camera.fov = glide.f0 + (glide.f1 - glide.f0) * e;
      camera.updateProjectionMatrix();
      camera.lookAt(camTarget);
      renderer.render(scene, camera);
      if (k >= 1) { glide = null; ticking = false; return; }
      requestAnimationFrame(tick);
    }

    function applyOrbit() {
      applyPose(orbitPose());
    }

    function setMode(m, instant) {
      mode = m;
      roofGroup.visible = (m !== 'hall');
      var ms = instant ? 0 : 620;
      if (m === 'hall') {
        flyTo(orbitPose(), ms);
      } else if (m === 'audience') {
        flyTo(audiencePose(), ms);
      } else if (m === 'seat' && current) {
        lookYaw = 0; lookPitch = 0;
        flyTo(seatPose(current), ms);
      }
      render();
      if (opts.onMode) opts.onMode(m);
    }

    function applySeatCam() {
      if (!current) return;
      var p = seatPose(current);
      camera.position.copy(p.pos);
      camTarget.copy(p.tgt);
      camera.fov = p.fov; camera.updateProjectionMatrix();
      camera.lookAt(camTarget);
      if (lookYaw || lookPitch) {
        camera.rotateY(lookYaw);
        camera.rotateX(lookPitch);
      }
    }

    function info(id) {
      var s = null;
      for (var i = 0; i < seatIndex.length; i++) if (seatIndex[i].id === id) { s = seatIndex[i]; break; }
      if (!s) return null;
      var dz = Math.abs(s.z + 3);          // stage centre line
      var dist = Math.sqrt(s.x * s.x + dz * dz);
      var ang = Math.atan2(Math.abs(s.x), dz) * 180 / Math.PI;
      return { id: id, dist: dist, angle: ang, row: String.fromCharCode(65 + s.row), z: s.z, x: s.x };
    }

    /* ---------------------------- interaction --------------------------- */
    var down = null, dragged = false;
    function onDown(e) {
      down = { x: e.clientX, y: e.clientY };
      dragged = false;
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    }
    function onMove(e) {
      if (!down) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) dragged = true;
      if (!dragged) return;
      if (mode === 'hall') {
        glide = null;
        orbit.az -= dx * 0.005;
        orbit.el = Math.max(0.14, Math.min(1.3, orbit.el + dy * 0.004));
        applyOrbit();
      } else if (mode === 'seat') {
        lookYaw = Math.max(-0.6, Math.min(0.6, lookYaw - dx * 0.004));
        lookPitch = Math.max(-0.3, Math.min(0.3, lookPitch - dy * 0.003));
        applySeatCam();
      } else {
        orbit.az -= dx * 0.004;
        applyOrbit();
        camera.position.set(0, 5.2, HALL.backZ - 0.8);
        camera.lookAt(new THREE.Vector3(0, 1.7, -2.5));
      }
      down = { x: e.clientX, y: e.clientY };
      render();
    }
    function onUp(e) {
      if (!down) return;
      var wasDrag = dragged;
      down = null;
      if (wasDrag) return;
      var rect = canvas.getBoundingClientRect();
      var p = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      var ray = new THREE.Raycaster();
      ray.setFromCamera(p, camera);
      var hits = ray.intersectObjects([pans, backs], false);
      if (!hits.length) return;
      var idx = hits[0].instanceId;
      if (idx === undefined || idx === null) return;
      var s = seatIndex[idx];
      if (state[idx] === 'sold') { if (opts.onSold) opts.onSold(s.id); return; }
      select(s.id);
    }
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', function () { down = null; });

    function select(id) {
      var found = -1;
      for (var i = 0; i < seatIndex.length; i++) if (seatIndex[i].id === id) { found = i; break; }
      if (found < 0) return null;
      if (current) {
        var prev = -1;
        for (var j = 0; j < seatIndex.length; j++) if (seatIndex[j].id === current.id) { prev = j; break; }
        if (prev >= 0) paint(prev, sold[seatIndex[prev].id] ? 'sold' : 'free');
      }
      paint(found, 'sel');
      current = seatIndex[found];
      render();
      if (opts.onPick) opts.onPick(id);
      return info(id);
    }

    /* ------------------------------ rendering --------------------------- */
    var pending = false;
    function render() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () {
        pending = false;
        renderer.render(scene, camera);
      });
    }

    function resize() {
      var w = canvas.clientWidth || 320;
      var h = canvas.clientHeight || 240;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render();
    }
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
    window.addEventListener('resize', resize);

    roofGroup.visible = false;
    applyOrbit();
    resize();
    renderer.shadowMap.needsUpdate = true;

    return {
      select: select,
      info: info,
      hall: function (instant) { setMode('hall', instant); },
      audience: function () { setMode('audience'); },
      viewSeat: function (id) {
        if (id) select(id);
        if (!current) return null;
        setMode('seat');
        return info(current.id);
      },
      resize: resize,
      dispose: function () {
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', onUp);
        renderer.dispose();
      },
      rows: HALL.rows,
      perRow: HALL.perRow
    };
  }

  window.SAK3D = { build: build, HALL: HALL };
})();
