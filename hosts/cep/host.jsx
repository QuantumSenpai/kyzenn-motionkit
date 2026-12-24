// ES3. The build inserts the shared schema and the three trusted handler files.
var KyzennMotionKit = (function () {
  var tables = null;
  var last,
    project,
    projectFile,
    serial = 0,
    busy = false,
    clipboard,
    seen = [];
  function check(ok, message) {
    if (!ok) throw Error(message);
  }
  function json(v) {
    if (typeof v === 'string')
      return (
        '"' +
        v.replace(/["\\\x00-\x1f\u2028\u2029]/g, function (c) {
          return '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4);
        }) +
        '"'
      );
    if (v === null || typeof v !== 'object') return String(v);
    var list = v instanceof Array,
      parts = [],
      k;
    if (list) for (k = 0; k < v.length; k++) parts.push(json(v[k]));
    else for (k in v) if (v.hasOwnProperty(k)) parts.push(json(k) + ':' + json(v[k]));
    return list ? '[' + parts.join(',') + ']' : '{' + parts.join(',') + '}';
  }
  function inspect() {
    var doc = app.project,
      comp = doc && doc.activeItem,
      c = {
        name: doc ? (doc.file ? doc.file.name : 'Untitled') : '',
        version: app.version,
        selection: { layers: 0, keys: 0, clips: 0 },
        photos: []
      },
      ids = [],
      i,
      j,
      l,
      props,
      p,
      media;
    var path = doc && doc.file ? doc.file.fsName : '';
    if (project !== doc || projectFile !== path) {
      projectFile = path;
      project = doc;
      serial++;
      clipboard = null;
    }
    if (doc) {
      media = doc.selection;
      if (media.length <= 64)
        for (i = 0; i < media.length; i++) {
          l = media[i];
          if (
            l instanceof FootageItem &&
            l.file &&
            !l.footageMissing &&
            l.mainSource.isStill &&
            l.width > 0 &&
            l.height > 0 &&
            l.pixelAspect === 1
          )
            c.photos.push({ id: l.id, name: l.name, width: l.width, height: l.height });
        }
      if (c.photos.length !== media.length) c.photos = [];
    }
    if (comp instanceof CompItem) {
      c.comp = {
        name: comp.name,
        width: comp.width,
        height: comp.height,
        fps: comp.frameRate,
        duration: comp.duration
      };
      c.time = comp.time;
      var layers = comp.selectedLayers;
      c.selection.layers = layers.length;
      if (layers.length > 64) c.issue = 'Select at most 64 layers';
      else
        for (i = 0; i < layers.length; i++) {
          l = layers[i];
          ids.push(l.id);
          if (l.locked || !l.enabled || !(l instanceof AVLayer) || l.threeDLayer)
            c.issue = 'Select unlocked, visible 2D AV layers';
          props = l.selectedProperties;
          if (props.length > 64) {
            c.issue = 'Select fewer properties';
            break;
          }
          for (j = 0; j < props.length; j++) {
            p = props[j];
            if (p.propertyType !== PropertyType.PROPERTY) continue;
            var keys = p.selectedKeys;
            c.selection.keys += keys.length;
            ids.push(pathOf(p), keys.length <= 64 ? keys.join(',') : 'many');
            if (keys.length && p.expression) c.issue = 'This property contains an expression';
            if (keys.length === 2 && !c.curve)
              try {
                var curve = readCurve(p, keys);
                if (curve) c.curve = curve;
              } catch (ignore) {}
          }
        }
    }
    c.token = [
      serial,
      doc ? doc.revision : 0,
      c.comp ? comp.id : 0,
      c.time || 0,
      ids.join(':'),
      json(c.photos)
    ].join('/');
    return c;
  }
  function pathOf(p) {
    var parts = [];
    while (p && p.propertyDepth) {
      parts.push(p.propertyIndex);
      p = p.parentProperty;
    }
    return parts.join('.');
  }
  function parse(raw) {
    check(raw.length <= 180000, 'Request too large');
    var values = raw.split('|'),
      index = 0;
    function take(max) {
      check(index < values.length, 'Missing parameter');
      var x = decodeURIComponent(values[index++]);
      check(x.length <= max && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(x), 'Invalid text');
      return x;
    }
    function number(lo, hi, integer) {
      var v = take(32),
        x = Number(v);
      check(
        v.length && isFinite(x) && x >= lo && x <= hi && (!integer || x === Math.floor(x)),
        'Invalid numeric value'
      );
      return x;
    }
    var r = { id: take(64), command: take(120), token: take(120000), p: {}, photos: [], units: [] };
    check(/^\d+-\d+-\d+-\d+$/.test(r.id), 'Invalid request ID');
    if (/^(doctor|marker|import|bin)$/.test(r.command)) {
      r.service = true;
      r.path = take(4096);
    } else if (r.command !== 'inspect') {
      check(tables.schema.hasOwnProperty(r.command), 'Unsupported command');
      var c = tables.schema[r.command],
        i,
        f,
        k,
        x,
        n,
        j,
        ok;
      r.c = c;
      for (i = 0; i < c.fields.length; i++) {
        k = c.fields[i][0];
        f = c.fields[i][1];
        if (typeof f.value === 'number') x = number(f.min, f.max, f.step === 1);
        else {
          x = take(k === 'script' || k === 'manual' ? 10000 : 160);
          if (f.options) {
            ok = false;
            for (j = 0; j < f.options.length; j++) if (x === f.options[j]) ok = true;
            check(ok, 'Invalid ' + k);
          }
          if (f.value.charAt(0) === '#') check(/^#[0-9a-f]{6}$/i.test(x), 'Invalid colour');
        }
        r.p[k] = x;
      }
      r.width = number(16, 8192, true);
      r.height = number(16, 8192, true);
      r.quality = take(10);
      check(/^(Lite|Balanced|Detailed)$/.test(r.quality), 'Invalid quality');
      n = number(0, 64, true);
      for (i = 0; i < n; i++)
        r.photos.push({
          id: number(1, 2147483647, true),
          duration: number(0.1, 120),
          x: number(0, 100),
          y: number(0, 100),
          fit: number(0, 1, true)
        });
      n = number(0, 256, true);
      for (i = 0; i < n; i++) {
        var unit = [],
          length = number(1, 10000, true);
        for (j = 0; j < length; j++) unit.push(take(10000));
        r.units.push(unit);
      }
    }
    check(index === values.length, 'Unexpected parameters');
    return r;
  }
  /* handlers */
  function dispatch(raw) {
    var started = new Date().getTime(),
      r,
      savedProps = [],
      reply = { status: 'error', error: '', summary: '' },
      opened = false,
      restore = false,
      layers,
      comp,
      i;
    if (busy) return json({ status: 'error', error: 'Busy' });
    busy = true;
    try {
      r = parse(raw);
      reply.id = r.id;
      reply.command = r.command;
      check(/^26\.[5-9]/.test(app.version), 'Unsupported After Effects version');
      var ctx = inspect();
      if (r.c || r.service) {
        check(
          project && last === r.token && ctx.token === last,
          'Project, playhead or selection changed. Refresh'
        );
        for (i = 0; i < seen.length; i++) check(seen[i] !== r.id, 'Duplicate request');
        seen.push(r.id);
        if (seen.length > 128) seen.shift();
        last = null;
        if (r.service) {
          var task = service(r, ctx);
          if (r.command !== 'doctor') {
            app.beginUndoGroup('MotionKit ' + r.command);
            opened = true;
          }
          reply.summary = task();
        } else {
          var cat = r.c.category,
            reel = cat === 'Reels',
            edit = cat === 'Motion' || cat === 'Curve' || cat === 'Speaker';
          check(reel || ctx.comp, 'Open a composition');
          comp = project.activeItem;
          layers = ctx.comp ? comp.selectedLayers : [];
          if (edit)
            check(
              !ctx.issue && layers.length && layers.length <= 64 && ctx.selection.keys <= 64,
              ctx.issue || 'Select editable layers or fewer keys'
            );
          var work = edit ? motion(r, comp, layers) : generate(r, comp, ctx);
          restore =
            !reel &&
            r.c.name !== 'Precompose' &&
            r.c.name !== 'Select portrait' &&
            (!edit || cat === 'Speaker' || r.c.name === 'Null controller');
          if (restore) for (i = 0; i < layers.length; i++) savedProps.push(layers[i].selectedProperties);
          if (r.c.name !== 'Select portrait' && !(r.c.name === 'Match transform' && r.p.mode === 'Copy')) {
            app.beginUndoGroup('MotionKit · ' + r.c.name);
            opened = true;
          }
          try {
            reply.summary = work();
          } finally {
            if (restore) {
              var after = comp.selectedLayers;
              for (i = 0; i < after.length; i++) after[i].selected = false;
              for (i = 0; i < layers.length; i++) {
                layers[i].selected = true;
                for (var q = 0; q < savedProps[i].length; q++) savedProps[i][q].selected = true;
              }
            }
          }
        }
      }
      reply.status = 'ok';
    } catch (e) {
      reply.status = 'error';
      reply.error = String(e);
    } finally {
      try {
        if (opened) app.endUndoGroup();
        if (reply.status === 'ok') {
          reply.context = inspect();
          last = reply.context.token;
        }
      } catch (e2) {
        reply.status = 'error';
        reply.error = String(e2);
      }
      busy = false;
    }
    reply.hostMs = new Date().getTime() - started;
    return json(reply);
  }
  return { dispatch: dispatch };
})();
