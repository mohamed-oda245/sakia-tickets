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
    backZ: 26, roofY: 7.2, wallH: 2.6, rake: 0.02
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
    renderer.toneMappingExposure = 0.95;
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
    var hemi = new THREE.HemisphereLight(0x1e2a35, 0x100d0b, 0.28);
    scene.add(hemi);
    scene.add(new THREE.AmbientLight(0x1a2026, 0.12));
    var top = new THREE.DirectionalLight(0x9fb2c4, 0.22);
    top.position.set(-6, 14, 16);
    scene.add(top);

    var key = new THREE.SpotLight(0xffdcb4, 2.1, 30, Math.PI / 6.2, 0.85, 1.5);
    key.position.set(0, 5.2, -0.4);
    key.target.position.set(0, 1.0, -2.6);
    key.castShadow = true;
    key.shadow.mapSize.width = 1024; key.shadow.mapSize.height = 1024;
    key.shadow.camera.near = 2; key.shadow.camera.far = 26;
    key.shadow.bias = -0.0012;
    scene.add(key); scene.add(key.target);

    var key2 = new THREE.SpotLight(0xffc98a, 0.55, 22, Math.PI / 7, 0.9, 1.6);
    key2.position.set(3.4, 4.9, -4.2);
    key2.target.position.set(1.2, 1.0, -2.0);
    scene.add(key2); scene.add(key2.target);

    var fillL = new THREE.SpotLight(0x9ecbff, 0.3, 44, Math.PI / 4, 0.8, 1.5);
    fillL.position.set(-7.5, 6.4, 5.5); fillL.target.position.set(-3, 1, 0);
    scene.add(fillL); scene.add(fillL.target);
    var fillR = new THREE.SpotLight(0x9ecbff, 0.3, 44, Math.PI / 4, 0.8, 1.5);
    fillR.position.set(7.5, 6.4, 5.5); fillR.target.position.set(3, 1, 0);
    scene.add(fillR); scene.add(fillR.target);

    var warmRow = new THREE.PointLight(0xffc78a, 0.22, 30, 1.7);
    warmRow.position.set(0, 5.4, 13);
    scene.add(warmRow);
    var nile = new THREE.PointLight(0x6fa8d8, 0.3, 38, 1.7);
    nile.position.set(-13, 4.5, 12);
    scene.add(nile);
    var spill = new THREE.PointLight(0xffb877, 0.18, 30, 1.6);
    spill.position.set(0, 2.2, 3.4);
    scene.add(spill);
    // house lights at quarter, three cans down the room
    [7, 13, 19].forEach(function (hz) {
      var hl = new THREE.PointLight(0xffe0bb, 0.1, 20, 1.8);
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
    /* Rebuilt as the object, not the symbol: matte black deck with a real edge,
       a hung truss with twelve fixtures and their pools on the deck, a dark cloth
       backdrop with masking legs, wing space darker than the stage, and the floor
       clutter a working stage carries. */
    var MAT = {
      deck:    new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.97, metalness: 0.02 }),
      deckEdge:new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.9,  metalness: 0.04 }),
      skirt:   new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.99, metalness: 0.0 }),
      cloth:   new THREE.MeshStandardMaterial({ color: 0x0c0e11, roughness: 1.0,  metalness: 0.0 }),
      steel:   new THREE.MeshStandardMaterial({ color: 0x1c1f23, roughness: 0.55, metalness: 0.42 }),
      lamp:    new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.78, metalness: 0.22 }),
      black:   new THREE.MeshStandardMaterial({ color: 0x0a0b0d, roughness: 0.98, metalness: 0.02 }),
      rubber:  new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.95, metalness: 0.0 }),
      wood:    new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.92, metalness: 0.0 })
    };
    [MAT.deck, MAT.deckEdge, MAT.skirt, MAT.cloth, MAT.black, MAT.rubber, MAT.wood].forEach(function (m) {
      m.envMapIntensity = 0.25;
    });

    // deck: thin top surface over a black skirt, so there is a real edge and a shadow line
    var deckTop = new THREE.Mesh(new THREE.BoxGeometry(HALL.stageW, 0.12, HALL.stageD + HALL.apron), MAT.deck);
    deckTop.position.set(0, HALL.stageH - 0.06, -(HALL.stageD - HALL.apron) / 2);
    deckTop.castShadow = true; deckTop.receiveShadow = true;
    scene.add(deckTop);

    var deckSkirt = new THREE.Mesh(new THREE.BoxGeometry(HALL.stageW - 0.04, HALL.stageH - 0.12, HALL.stageD + HALL.apron - 0.04), MAT.skirt);
    deckSkirt.position.set(0, (HALL.stageH - 0.12) / 2, -(HALL.stageD - HALL.apron) / 2);
    scene.add(deckSkirt);

    // front lip and the shadow line under it
    var lip = new THREE.Mesh(new THREE.BoxGeometry(HALL.stageW + 0.08, 0.07, 0.05), MAT.deckEdge);
    lip.position.set(0, HALL.stageH - 0.035, 1.86);
    scene.add(lip);
    var lipShadow = new THREE.Mesh(new THREE.PlaneGeometry(HALL.stageW + 0.4, 0.55), (function () {
      var c = document.createElement('canvas'); c.width = 8; c.height = 32;
      var g = c.getContext('2d');
      var grd = g.createLinearGradient(0, 0, 0, 32);
      grd.addColorStop(0, 'rgba(0,0,0,.75)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 8, 32);
      return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
    })());
    lipShadow.rotation.x = -Math.PI / 2;
    lipShadow.position.set(0, 0.016, 2.16);
    scene.add(lipShadow);

    // cables taped along the front edge: what a stage actually looks like from row one
    var cableMat = new THREE.MeshStandardMaterial({ color: 0x0d0f11, roughness: 0.96, metalness: 0.02 });
    [-0.35, -0.12, 0.1, 0.3].forEach(function (off, i) {
      var cable = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, HALL.stageW - 0.6, 6), cableMat);
      cable.rotation.z = Math.PI / 2;
      cable.position.set(0, HALL.stageH + 0.018, 1.62 + off);
      scene.add(cable);
    });
    for (var tp = -5.4; tp <= 5.4; tp += 1.2) {
      var tape = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.006, 0.62), cableMat);
      tape.position.set(tp, HALL.stageH + 0.024, 1.62);
      scene.add(tape);
    }

    // backdrop: dark printed cloth, low contrast, so it reads as depth and not a screen
    var clothTex = (function () {
      var c = document.createElement('canvas'); c.width = 512; c.height = 256;
      var g = c.getContext('2d');
      g.fillStyle = '#0b0d10'; g.fillRect(0, 0, 512, 256);
      var glow = g.createRadialGradient(256, 150, 10, 256, 150, 240);
      glow.addColorStop(0, 'rgba(48,66,84,.55)');
      glow.addColorStop(0.5, 'rgba(28,40,54,.35)');
      glow.addColorStop(1, 'rgba(10,12,15,0)');
      g.fillStyle = glow; g.fillRect(0, 0, 512, 256);
      for (var i = 0; i < 9000; i++) {
        g.fillStyle = 'rgba(' + (Math.random() > 0.5 ? '255,255,255,' : '0,0,0,') + (Math.random() * 0.035) + ')';
        g.fillRect(Math.random() * 512, Math.random() * 256, 2, 2);
      }
      var vig = g.createRadialGradient(256, 128, 60, 256, 128, 330);
      vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,.7)');
      g.fillStyle = vig; g.fillRect(0, 0, 512, 256);
      return new THREE.CanvasTexture(c);
    })();
    var backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(HALL.stageW, HALL.backdropH),
      new THREE.MeshStandardMaterial({ map: clothTex, roughness: 1.0, metalness: 0.0 })
    );
    backdrop.position.set(0, HALL.stageH + HALL.backdropH / 2, -HALL.stageD + 0.06);
    scene.add(backdrop);

    // masking legs, in front of the cloth, blacker than it
    [-1, 1].forEach(function (sd) {
      var leg = new THREE.Mesh(new THREE.BoxGeometry(1.7, HALL.backdropH + 0.3, 0.12), MAT.cloth);
      leg.position.set(sd * 5.15, HALL.stageH + HALL.backdropH / 2, -HALL.stageD + 0.5);
      scene.add(leg);
    });

    // wing space: darker than the stage, which is what gives a stage depth
    [-1, 1].forEach(function (s) {
      var wing = new THREE.Mesh(new THREE.BoxGeometry(3.4, 6.4, 6.6), MAT.black);
      wing.position.set(s * 9.3, 3.2, -3);
      scene.add(wing);
    });

    // organizer's logo panel, small, on a stand at stage right - not a floating red box
    var bannerTex = (function () {
      var c = document.createElement('canvas'); c.width = 256; c.height = 160;
      var g = c.getContext('2d');
      g.fillStyle = '#7d1a17'; g.fillRect(0, 0, 256, 160);
      g.fillStyle = 'rgba(255,236,214,.9)';
      g.font = '600 26px ui-sans-serif, system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText('ساقية الصاوي', 128, 76);
      g.font = '400 15px ui-sans-serif, system-ui, sans-serif';
      g.fillStyle = 'rgba(255,236,214,.72)';
      g.fillText('EL SAWY CULTUREWHEEL', 128, 104);
      for (var i = 0; i < 2600; i++) {
        g.fillStyle = 'rgba(0,0,0,' + (Math.random() * 0.05) + ')';
        g.fillRect(Math.random() * 256, Math.random() * 160, 2, 2);
      }
      return new THREE.CanvasTexture(c);
    })();
    var banner = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.95),
      new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.95, metalness: 0.0 })
    );
    banner.position.set(4.55, HALL.stageH + 1.55, -HALL.stageD + 0.62);
    scene.add(banner);
    var bannerStand = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.55, 6), MAT.steel);
    bannerStand.position.set(4.55, HALL.stageH + 0.78, -HALL.stageD + 0.7);
    scene.add(bannerStand);

    /* ------------------------------- truss ------------------------------ */
    var trussY = 5.35, trussZ = -0.45, trussLen = 12.4;
    var chordGeo = new THREE.CylinderGeometry(0.045, 0.045, trussLen, 8);
    [-0.16, 0.16].forEach(function (dy) {
      [ -0.16, 0.16 ].forEach(function (dz) {
        var chord = new THREE.Mesh(chordGeo, MAT.steel);
        chord.rotation.z = Math.PI / 2;
        chord.position.set(0, trussY + dy, trussZ + dz);
        scene.add(chord);
      });
    });
    for (var bx = -trussLen / 2; bx <= trussLen / 2; bx += 0.62) {
      [-0.16, 0.16].forEach(function (dz) {
        var brace = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.46, 5), MAT.steel);
        brace.position.set(bx, trussY, trussZ + dz);
        brace.rotation.x = (Math.round(bx / 0.62) % 2) ? 0.72 : -0.72;
        scene.add(brace);
      });
      var cross = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.45, 5), MAT.steel);
      cross.position.set(bx, trussY, trussZ);
      cross.rotation.z = 0.9;
      scene.add(cross);
    }
    // vertical towers carrying the truss
    [-1, 1].forEach(function (s) {
      var tower = new THREE.Mesh(new THREE.BoxGeometry(0.28, trussY - HALL.stageH, 0.28), MAT.steel);
      tower.position.set(s * 6.15, HALL.stageH + (trussY - HALL.stageH) / 2, trussZ);
      scene.add(tower);
    });

    /* twelve fixtures hung on the truss, each with body, yoke and its pool on the deck */
    var lensMat = new THREE.MeshBasicMaterial({ color: 0xffe6c4 });
    var poolTex = (function () {
      var c = document.createElement('canvas'); c.width = c.height = 128;
      var g = c.getContext('2d');
      var r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      r.addColorStop(0, 'rgba(255,228,190,.85)');
      r.addColorStop(0.45, 'rgba(255,214,164,.34)');
      r.addColorStop(1, 'rgba(255,200,150,0)');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    })();
    var beamTex = (function () {
      var c = document.createElement('canvas'); c.width = 32; c.height = 128;
      var g = c.getContext('2d');
      var grd = g.createLinearGradient(0, 0, 0, 128);
      grd.addColorStop(0, 'rgba(255,226,186,.5)');
      grd.addColorStop(0.7, 'rgba(255,214,170,.13)');
      grd.addColorStop(1, 'rgba(255,200,150,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 32, 128);
      return new THREE.CanvasTexture(c);
    })();
    for (var fi = 0; fi < 12; fi++) {
      var fx = -5.5 + fi * 1.0;
      var g = new THREE.Group();
      var yoke = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.06), MAT.lamp);
      yoke.position.set(-0.13, 0.14, 0); g.add(yoke);
      var yoke2 = yoke.clone(); yoke2.position.x = 0.13; g.add(yoke2);
      var body = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.34, 10), MAT.lamp);
      body.position.y = -0.06; g.add(body);
      var lens = new THREE.Mesh(new THREE.CircleGeometry(0.085, 12), lensMat);
      lens.rotation.x = -Math.PI / 2; lens.position.y = -0.235; g.add(lens);
      g.position.set(fx, trussY - 0.2, trussZ);
      g.rotation.x = 0.42;              // aimed down and toward the deck
      g.rotation.z = (fx / 6) * 0.12;   // fanned a little outward
      scene.add(g);

      var pool = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 3.3), new THREE.MeshBasicMaterial({
        map: poolTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5
      }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(fx * 0.92, HALL.stageH + 0.012, trussZ + 2.5);
      scene.add(pool);

      var beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 1.05, 3.6, 10, 1, true), new THREE.MeshBasicMaterial({
        map: beamTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        opacity: 0.075, side: THREE.DoubleSide
      }));
      beam.position.set(fx * 0.96, trussY - 1.9, trussZ + 1.25);
      beam.rotation.x = 0.42;
      scene.add(beam);
    }

    /* --------------------------- floor clutter -------------------------- */
    // two wedges angled at the front, as every working stage has
    [-1, 1].forEach(function (s) {
      var wedge = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.4, 0.56), MAT.rubber);
      wedge.position.set(s * 2.15, HALL.stageH + 0.2, 1.15);
      wedge.rotation.y = -s * 0.28;
      wedge.rotation.x = -0.16;
      wedge.castShadow = true;
      scene.add(wedge);
      var grille = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.26), new THREE.MeshStandardMaterial({ color: 0x191c1f, roughness: 0.95 }));
      grille.position.set(s * 2.15, HALL.stageH + 0.24, 1.43);
      grille.rotation.y = -s * 0.28;
      scene.add(grille);
    });

    // mic stands
    [[-1.35, -1.6], [1.45, -1.9]].forEach(function (mp) {
      var base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 12), MAT.steel);
      base.position.set(mp[0], HALL.stageH + 0.015, mp[1]);
      scene.add(base);
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.45, 6), MAT.steel);
      pole.position.set(mp[0], HALL.stageH + 0.73, mp[1]);
      scene.add(pole);
      var boom = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 6), MAT.steel);
      boom.position.set(mp[0] + 0.26, HALL.stageH + 1.44, mp[1] + 0.1);
      boom.rotation.z = 1.05;
      scene.add(boom);
      var mic = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.14, 8), MAT.lamp);
      mic.position.set(mp[0] + 0.5, HALL.stageH + 1.42, mp[1] + 0.12);
      mic.rotation.z = 1.2;
      scene.add(mic);
    });

    // keyboard on an X stand, stage left
    var kbStandMat = MAT.steel;
    [-0.35, 0.35].forEach(function (kx) {
      var leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.05), kbStandMat);
      leg.position.set(-3.3 + kx, HALL.stageH + 0.36, -2.2);
      leg.rotation.z = kx > 0 ? -0.35 : 0.35;
      scene.add(leg);
    });
    var kb = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.1, 0.32), MAT.black);
    kb.position.set(-3.3, HALL.stageH + 0.76, -2.2);
    kb.rotation.y = 0.18;
    kb.castShadow = true;
    scene.add(kb);
    var kbKeys = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.2), new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.85 }));
    kbKeys.position.set(-3.3, HALL.stageH + 0.815, -2.2);
    kbKeys.rotation.x = -Math.PI / 2;
    kbKeys.rotation.z = -0.18;
    scene.add(kbKeys);

    // drum riser and kit, stage right
    var riser2 = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.34, 2.1), MAT.black);
    riser2.position.set(2.4, HALL.stageH + 0.17, -4.0);
    riser2.castShadow = true; riser2.receiveShadow = true;
    scene.add(riser2);
    var kitBase = HALL.stageH + 0.34;
    var kick = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.42, 14), MAT.wood);
    kick.rotation.z = Math.PI / 2;
    kick.position.set(2.1, kitBase + 0.34, -4.05);
    scene.add(kick);
    [[2.75, 0.72, -4.1], [2.55, 0.68, -3.7]].forEach(function (t) {
      var tom = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 12), MAT.wood);
      tom.position.set(t[0], kitBase + t[1], t[2]);
      scene.add(tom);
    });
    [[1.75, 1.0], [3.15, 1.05]].forEach(function (cy) {
      var cym = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.012, 14), MAT.steel);
      cym.position.set(cy[0], kitBase + cy[1], -4.2);
      scene.add(cym);
    });

    // performer and a music stand, centre
    var figMat = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.96, metalness: 0.0 });
    var torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.6, 0.21), figMat);
    torso.position.set(-0.35, HALL.stageH + 1.24, -2.5);
    torso.castShadow = true;
    scene.add(torso);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), figMat);
    head.position.set(-0.35, HALL.stageH + 1.63, -2.5);
    scene.add(head);
    var legs = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.92, 0.2), figMat);
    legs.position.set(-0.35, HALL.stageH + 0.5, -2.5);
    scene.add(legs);
    var msPole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.1, 6), MAT.steel);
    msPole.position.set(0.75, HALL.stageH + 0.55, -2.4);
    scene.add(msPole);
    var msPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.02), MAT.black);
    msPlate.position.set(0.75, HALL.stageH + 1.12, -2.4);
    msPlate.rotation.x = -0.35;
    scene.add(msPlate);
    var msBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 10), MAT.steel);
    msBase.position.set(0.75, HALL.stageH + 0.015, -2.4);
    scene.add(msBase);

    // side steps up to the deck
    [0, 1].forEach(function (k) {
      var st = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.34 * (k + 1), 0.42), MAT.black);
      st.position.set(-7.4, 0.17 * (k + 1), 2.05 - k * 0.42);
      scene.add(st);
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


    // PA stacks at the wings
    var paMat = new THREE.MeshStandardMaterial({ color: 0x111417, roughness: 0.94, metalness: 0.05 });
    [-1, 1].forEach(function (sx) {
      var stack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.0, 0.7), paMat);
      stack.position.set(sx * 6.5, HALL.stageH + 1.0, -1.6);
      stack.castShadow = true;
      scene.add(stack);
      var stack2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.05, 0.7), paMat);
      stack2.position.set(sx * 6.5, HALL.stageH + 2.55, -1.6);
      scene.add(stack2);
    });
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
      var ry = (s.row || 0) * (HALL.rake || 0);
      m4.compose(new THREE.Vector3(s.x, 0.45 + ry, s.z), q, new THREE.Vector3(1, 1, 1));
      pans.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(s.x, 0.74 + ry, s.z + 0.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0, 0)), new THREE.Vector3(1, 1, 1));
      backs.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(s.x - 0.17, 0.21 + ry, s.z + 0.06), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
      legs.setMatrixAt(i * 2, m4);
      m4.compose(new THREE.Vector3(s.x + 0.17, 0.21 + ry, s.z + 0.06), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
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
      return { pos: new THREE.Vector3(s.x, 1.24 + (s.row || 0) * (HALL.rake || 0), s.z - 0.06), tgt: new THREE.Vector3(0, 1.62 + (s.row || 0) * (HALL.rake || 0) * 0.6, -3.4), fov: 67 };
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
