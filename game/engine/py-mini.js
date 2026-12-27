/*
 * engine/py-mini.js — безопасный лёгкий интерпретатор подмножества Python на чистом JS.
 * Без eval()/Function(), с защитой от бесконечных циклов и понятными ошибками на русском.
 * Поддерживает: числа (включая 0x/0b/0o), строки, списки, словари {k:v}, множества set(),
 * булевы значения, срезы [a:b:c], побитовые операторы (& | ^ ~ << >>),
 * bin/hex/oct/int(s, base), def/return, if/elif/else, for ... in ..., while,
 * print/len/range/str/abs/min/max/sum/list и API игры.
 */
(function (root) {
  'use strict';

  function PyError(line, msg) {
    this.name = 'PyError';
    this.line = line;
    this.message = line ? `Строка ${line}: ${msg}` : msg;
  }
  PyError.prototype = Object.create(Error.prototype);

  function isPlainDict(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Set);
  }

  // --- Tokenizer for single Python expression ---
  function tokenizeExpr(src, lineNo) {
    const tokens = [];
    let i = 0;
    const n = src.length;
    const multi = ['==', '!=', '<=', '>=', '//', '**', '<<', '>>'];
    const keywords = new Set(['and', 'or', 'not', 'in', 'True', 'False', 'None']);

    while (i < n) {
      const ch = src[i];
      if (ch === ' ' || ch === '\t' || ch === '\r') { i++; continue; }
      if (ch === '#') break;

      if (ch === '"' || ch === "'") {
        const quote = ch;
        let j = i + 1;
        let out = '';
        let closed = false;
        while (j < n) {
          if (src[j] === '\\' && j + 1 < n) {
            const nxt = src[j + 1];
            out += nxt === 'n' ? '\n' : nxt === 't' ? '\t' : nxt;
            j += 2;
            continue;
          }
          if (src[j] === quote) { closed = true; j++; break; }
          out += src[j++];
        }
        if (!closed) throw new PyError(lineNo, 'Незакрытая строка (проверь кавычки)');
        tokens.push({ t: 'str', v: out });
        i = j;
        continue;
      }

      if (/[0-9]/.test(ch)) {
        // 0x / 0b / 0o literals
        if (ch === '0' && i + 1 < n && /[xXbBoO]/.test(src[i + 1])) {
          const baseChar = src[i + 1].toLowerCase();
          const re = baseChar === 'x' ? /[0-9a-fA-F_]/ : baseChar === 'b' ? /[01_]/ : /[0-7_]/;
          let j = i + 2;
          while (j < n && re.test(src[j])) j++;
          const digits = src.slice(i + 2, j).replace(/_/g, '');
          if (!digits) throw new PyError(lineNo, `Некорректное число «${src.slice(i, j)}»`);
          const base = baseChar === 'x' ? 16 : baseChar === 'b' ? 2 : 8;
          tokens.push({ t: 'num', v: parseInt(digits, base) });
          i = j;
          continue;
        }
        let j = i;
        let dot = false;
        while (j < n && (/[0-9]/.test(src[j]) || (src[j] === '.' && !dot))) {
          if (src[j] === '.') dot = true;
          j++;
        }
        tokens.push({ t: 'num', v: Number(src.slice(i, j)) });
        i = j;
        continue;
      }

      if (/[A-Za-z_\u0400-\u04FF]/.test(ch)) {
        let j = i;
        while (j < n && /[A-Za-z0-9_\u0400-\u04FF]/.test(src[j])) j++;
        const word = src.slice(i, j);
        tokens.push({ t: keywords.has(word) ? 'kw' : 'id', v: word });
        i = j;
        continue;
      }

      const two = src.slice(i, i + 2);
      if (multi.includes(two)) {
        tokens.push({ t: 'op', v: two });
        i += 2;
        continue;
      }

      if ('+-*/%<>()[]{}.,:&|^~'.includes(ch)) {
        tokens.push({ t: 'op', v: ch });
        i++;
        continue;
      }

      throw new PyError(lineNo, `Неожиданный символ «${ch}»`);
    }
    return tokens;
  }

  function isTruthy(v) {
    if (v === null || v === undefined || v === false || v === 0 || v === '') return false;
    if (Array.isArray(v)) return v.length > 0;
    if (v instanceof Set) return v.size > 0;
    if (isPlainDict(v)) return Object.keys(v).length > 0;
    return true;
  }

  function pyStr(v) {
    if (v === null || v === undefined) return 'None';
    if (v === true) return 'True';
    if (v === false) return 'False';
    if (Array.isArray(v)) return '[' + v.map(x => typeof x === 'string' ? `'${x}'` : pyStr(x)).join(', ') + ']';
    if (v instanceof Set) {
      if (v.size === 0) return 'set()';
      return '{' + Array.from(v).map(x => typeof x === 'string' ? `'${x}'` : pyStr(x)).join(', ') + '}';
    }
    if (isPlainDict(v)) {
      const entries = Object.keys(v).map(k => `'${k}': ${typeof v[k] === 'string' ? `'${v[k]}'` : pyStr(v[k])}`);
      return '{' + entries.join(', ') + '}';
    }
    return String(v);
  }

  function pySlice(seq, start, stop, step, lineNo) {
    if (typeof seq !== 'string' && !Array.isArray(seq)) {
      throw new PyError(lineNo, 'Срез применим только к строке или списку');
    }
    const len = seq.length;
    const st = step === null || step === undefined ? 1 : Number(step);
    if (!Number.isInteger(st) || st === 0) throw new PyError(lineNo, 'Шаг среза должен быть ненулевым целым числом');

    let a, b;
    if (st > 0) {
      a = start === null || start === undefined ? 0 : (start < 0 ? Math.max(0, len + start) : Math.min(len, start));
      b = stop === null || stop === undefined ? len : (stop < 0 ? Math.max(0, len + stop) : Math.min(len, stop));
    } else {
      a = start === null || start === undefined ? len - 1 : (start < 0 ? Math.max(-1, len + start) : Math.min(len - 1, start));
      b = stop === null || stop === undefined ? -1 : (stop < 0 ? Math.max(-1, len + stop) : Math.min(len - 1, stop));
    }
    const res = [];
    if (st > 0) {
      for (let k = a; k < b; k += st) res.push(seq[k]);
    } else {
      for (let k = a; k > b; k += st) res.push(seq[k]);
    }
    return typeof seq === 'string' ? res.join('') : res;
  }

  function lookupVar(name, env, ctx) {
    if (Object.prototype.hasOwnProperty.call(env, name)) return { found: true, value: env[name] };
    if (ctx.globalEnv && Object.prototype.hasOwnProperty.call(ctx.globalEnv, name)) {
      return { found: true, value: ctx.globalEnv[name] };
    }
    if (Object.prototype.hasOwnProperty.call(ctx.builtins, name)) return { found: true, value: ctx.builtins[name] };
    return { found: false, value: undefined };
  }

  function evalExpr(exprStr, env, ctx, lineNo) {
    const tokens = tokenizeExpr(exprStr, lineNo);
    let pos = 0;
    const peek = (k = 0) => tokens[pos + k];
    const eat = (t, v) => {
      const tok = tokens[pos];
      if (!tok || (t && tok.t !== t) || (v !== undefined && tok.v !== v)) {
        throw new PyError(lineNo, `Ожидалось «${v || t}»`);
      }
      pos++;
      return tok;
    };

    function parseOr() {
      let left = parseAnd();
      while (peek() && peek().t === 'kw' && peek().v === 'or') {
        pos++;
        const right = parseAnd();
        left = isTruthy(left) ? left : right;
      }
      return left;
    }

    function parseAnd() {
      let left = parseNot();
      while (peek() && peek().t === 'kw' && peek().v === 'and') {
        pos++;
        const right = parseNot();
        left = isTruthy(left) ? right : left;
      }
      return left;
    }

    function parseNot() {
      if (peek() && peek().t === 'kw' && peek().v === 'not') {
        pos++;
        return !isTruthy(parseNot());
      }
      return parseCmp();
    }

    function contains(container, item) {
      if (typeof container === 'string') return container.includes(String(item));
      if (Array.isArray(container)) return container.includes(item);
      if (container instanceof Set) return container.has(item);
      if (isPlainDict(container)) return Object.prototype.hasOwnProperty.call(container, String(item));
      throw new PyError(lineNo, 'Оператор in работает со строками, списками, словарями и множествами');
    }

    function parseCmp() {
      let left = parseBitOr();
      while (peek()) {
        const tok = peek();
        if (tok.t === 'op' && ['==', '!=', '<', '<=', '>', '>='].includes(tok.v)) {
          pos++;
          const right = parseBitOr();
          if (tok.v === '==') left = left === right;
          else if (tok.v === '!=') left = left !== right;
          else if (tok.v === '<') left = left < right;
          else if (tok.v === '<=') left = left <= right;
          else if (tok.v === '>') left = left > right;
          else if (tok.v === '>=') left = left >= right;
        } else if (tok.t === 'kw' && tok.v === 'in') {
          pos++;
          const right = parseBitOr();
          left = contains(right, left);
        } else if (tok.t === 'kw' && tok.v === 'not' && peek(1) && peek(1).t === 'kw' && peek(1).v === 'in') {
          pos += 2;
          const right = parseBitOr();
          left = !contains(right, left);
        } else {
          break;
        }
      }
      return left;
    }

    function parseBitOr() {
      let left = parseBitXor();
      while (peek() && peek().t === 'op' && peek().v === '|') {
        pos++;
        const right = parseBitXor();
        if (left instanceof Set && right instanceof Set) {
          left = new Set([...left, ...right]);
        } else {
          left = (left | 0) | (right | 0);
        }
      }
      return left;
    }

    function parseBitXor() {
      let left = parseBitAnd();
      while (peek() && peek().t === 'op' && peek().v === '^') {
        pos++;
        const right = parseBitAnd();
        left = (left | 0) ^ (right | 0);
      }
      return left;
    }

    function parseBitAnd() {
      let left = parseShift();
      while (peek() && peek().t === 'op' && peek().v === '&') {
        pos++;
        const right = parseShift();
        if (left instanceof Set && right instanceof Set) {
          left = new Set([...left].filter(x => right.has(x)));
        } else {
          left = (left | 0) & (right | 0);
        }
      }
      return left;
    }

    function parseShift() {
      let left = parseAdd();
      while (peek() && peek().t === 'op' && (peek().v === '<<' || peek().v === '>>')) {
        const op = tokens[pos++].v;
        const right = parseAdd();
        left = op === '<<' ? ((left | 0) << (right | 0)) : ((left | 0) >> (right | 0));
      }
      return left;
    }

    function parseAdd() {
      let left = parseMul();
      while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
        const op = tokens[pos++].v;
        const right = parseMul();
        if (op === '+') {
          if (Array.isArray(left) && Array.isArray(right)) left = left.concat(right);
          else left = left + right;
        } else {
          if (left instanceof Set && right instanceof Set) {
            left = new Set([...left].filter(x => !right.has(x)));
          } else {
            left = left - right;
          }
        }
      }
      return left;
    }

    function parseMul() {
      let left = parseUnary();
      while (peek() && peek().t === 'op' && ['*', '/', '//', '%'].includes(peek().v)) {
        const op = tokens[pos++].v;
        const right = parseUnary();
        if (op === '*') {
          if (typeof left === 'string' && typeof right === 'number') left = left.repeat(Math.max(0, right));
          else left = left * right;
        } else if (op === '/') {
          if (right === 0) throw new PyError(lineNo, 'Деление на ноль');
          left = left / right;
        } else if (op === '//') {
          if (right === 0) throw new PyError(lineNo, 'Деление на ноль');
          left = Math.floor(left / right);
        } else if (op === '%') {
          if (right === 0) throw new PyError(lineNo, 'Деление на ноль');
          left = ((left % right) + right) % right;
        }
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().t === 'op' && peek().v === '-') {
        pos++;
        return -parseUnary();
      }
      if (peek() && peek().t === 'op' && peek().v === '+') {
        pos++;
        return +parseUnary();
      }
      if (peek() && peek().t === 'op' && peek().v === '~') {
        pos++;
        return ~(parseUnary() | 0);
      }
      return parsePower();
    }

    function parsePower() {
      let base = parsePostfix();
      if (peek() && peek().t === 'op' && peek().v === '**') {
        pos++;
        const exp = parseUnary();
        base = Math.pow(base, exp);
      }
      return base;
    }

    function callMethod(obj, method, args) {
      if (typeof obj === 'string') {
        if (method === 'lower') return obj.toLowerCase();
        if (method === 'upper') return obj.toUpperCase();
        if (method === 'strip') {
          if (!args.length) return obj.trim();
          const chars = String(args[0]).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return obj.replace(new RegExp(`^[${chars}]+|[${chars}]+$`, 'g'), '');
        }
        if (method === 'lstrip') {
          if (!args.length) return obj.trimStart();
          const chars = String(args[0]).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return obj.replace(new RegExp(`^[${chars}]+`, 'g'), '');
        }
        if (method === 'rstrip') {
          if (!args.length) return obj.trimEnd();
          const chars = String(args[0]).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return obj.replace(new RegExp(`[${chars}]+$`, 'g'), '');
        }
        if (method === 'replace') return obj.split(String(args[0])).join(String(args[1] ?? ''));
        if (method === 'startswith') return obj.startsWith(String(args[0]));
        if (method === 'endswith') return obj.endsWith(String(args[0]));
        if (method === 'split') return args.length ? obj.split(String(args[0])) : obj.trim().split(/\s+/).filter(Boolean);
        if (method === 'join') return Array.isArray(args[0]) ? args[0].map(pyStr).join(obj) : '';
        if (method === 'find') return obj.indexOf(String(args[0]));
      }
      if (Array.isArray(obj)) {
        if (method === 'append') { obj.push(args[0]); return null; }
        if (method === 'pop') return obj.pop();
        if (method === 'count') return obj.filter(x => x === args[0]).length;
        if (method === 'sort') { obj.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); return null; }
      }
      if (obj instanceof Set) {
        if (method === 'add') { obj.add(args[0]); return null; }
        if (method === 'remove' || method === 'discard') { obj.delete(args[0]); return null; }
      }
      if (isPlainDict(obj)) {
        if (method === 'get') {
          const k = String(args[0]);
          return Object.prototype.hasOwnProperty.call(obj, k) ? obj[k] : (args.length > 1 ? args[1] : null);
        }
        if (method === 'keys') return Object.keys(obj);
        if (method === 'values') return Object.values(obj);
        if (method === 'items') return Object.entries(obj);
      }
      throw new PyError(lineNo, `Неизвестный метод .${method}()`);
    }

    function parsePostfix() {
      let val = parsePrimary();
      while (peek()) {
        if (peek().t === 'op' && peek().v === '.') {
          pos++;
          const m = eat('id').v;
          if (peek() && peek().t === 'op' && peek().v === '(') {
            pos++;
            const args = [];
            if (!(peek() && peek().t === 'op' && peek().v === ')')) {
              args.push(parseOr());
              while (peek() && peek().t === 'op' && peek().v === ',') {
                pos++;
                if (peek() && peek().t === 'op' && peek().v === ')') break;
                args.push(parseOr());
              }
            }
            eat('op', ')');
            val = callMethod(val, m, args);
          } else {
            throw new PyError(lineNo, `Неизвестный атрибут .${m}`);
          }
        } else if (peek().t === 'op' && peek().v === '(') {
          pos++;
          const args = [];
          if (!(peek() && peek().t === 'op' && peek().v === ')')) {
            args.push(parseOr());
            while (peek() && peek().t === 'op' && peek().v === ',') {
              pos++;
              if (peek() && peek().t === 'op' && peek().v === ')') break;
              args.push(parseOr());
            }
          }
          eat('op', ')');
          if (typeof val !== 'function') throw new PyError(lineNo, 'Этот объект нельзя вызвать как функцию');
          val = val(...args);
        } else if (peek().t === 'op' && peek().v === '[') {
          pos++;
          let isSlice = false;
          let a = null, b = null, c = null;
          if (peek() && peek().t === 'op' && peek().v === ':') {
            isSlice = true;
          } else {
            a = parseOr();
            if (peek() && peek().t === 'op' && peek().v === ':') isSlice = true;
          }
          if (isSlice) {
            eat('op', ':');
            if (peek() && !(peek().t === 'op' && (peek().v === ':' || peek().v === ']'))) {
              b = parseOr();
            }
            if (peek() && peek().t === 'op' && peek().v === ':') {
              pos++;
              if (peek() && !(peek().t === 'op' && peek().v === ']')) {
                c = parseOr();
              }
            }
            eat('op', ']');
            val = pySlice(val, a, b, c, lineNo);
          } else {
            eat('op', ']');
            if (isPlainDict(val)) {
              const k = String(a);
              if (!Object.prototype.hasOwnProperty.call(val, k)) {
                throw new PyError(lineNo, `Ключ «${k}» не найден в словаре`);
              }
              val = val[k];
            } else if (typeof val === 'string' || Array.isArray(val)) {
              const idx = a < 0 ? val.length + a : a;
              if (idx < 0 || idx >= val.length) throw new PyError(lineNo, `Индекс ${a} вышел за пределы`);
              val = val[idx];
            } else {
              throw new PyError(lineNo, 'Индексация применима к строке, списку или словарю');
            }
          }
        } else {
          break;
        }
      }
      return val;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new PyError(lineNo, 'Незавершённое выражение');
      if (tok.t === 'num' || tok.t === 'str') { pos++; return tok.v; }
      if (tok.t === 'kw') {
        if (tok.v === 'True') { pos++; return true; }
        if (tok.v === 'False') { pos++; return false; }
        if (tok.v === 'None') { pos++; return null; }
      }
      if (tok.t === 'id') {
        pos++;
        const found = lookupVar(tok.v, env, ctx);
        if (found.found) return found.value;
        throw new PyError(lineNo, `Неизвестная переменная или функция «${tok.v}»`);
      }
      if (tok.t === 'op' && tok.v === '(') {
        pos++;
        const v = parseOr();
        eat('op', ')');
        return v;
      }
      if (tok.t === 'op' && tok.v === '[') {
        pos++;
        const arr = [];
        if (!(peek() && peek().t === 'op' && peek().v === ']')) {
          arr.push(parseOr());
          while (peek() && peek().t === 'op' && peek().v === ',') {
            pos++;
            if (peek() && peek().t === 'op' && peek().v === ']') break;
            arr.push(parseOr());
          }
        }
        eat('op', ']');
        return arr;
      }
      if (tok.t === 'op' && tok.v === '{') {
        pos++;
        if (peek() && peek().t === 'op' && peek().v === '}') {
          pos++;
          return Object.create(null);
        }
        const first = parseOr();
        if (peek() && peek().t === 'op' && peek().v === ':') {
          // Dict literal {k: v, ...}
          pos++;
          const dict = Object.create(null);
          dict[String(first)] = parseOr();
          while (peek() && peek().t === 'op' && peek().v === ',') {
            pos++;
            if (peek() && peek().t === 'op' && peek().v === '}') break;
            const k = parseOr();
            eat('op', ':');
            dict[String(k)] = parseOr();
          }
          eat('op', '}');
          return dict;
        } else {
          // Set literal {a, b, ...}
          const s = new Set([first]);
          while (peek() && peek().t === 'op' && peek().v === ',') {
            pos++;
            if (peek() && peek().t === 'op' && peek().v === '}') break;
            s.add(parseOr());
          }
          eat('op', '}');
          return s;
        }
      }
      throw new PyError(lineNo, `Неожиданный токен «${tok.v}»`);
    }

    const result = parseOr();
    if (pos < tokens.length) {
      throw new PyError(lineNo, `Лишние символы начиная с «${tokens[pos].v}»`);
    }
    return result;
  }

  // --- Strip comments outside strings ---
  function stripComment(line) {
    let inStr = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inStr) {
        if (ch === '\\') { i++; continue; }
        if (ch === inStr) inStr = null;
      } else {
        if (ch === '"' || ch === "'") inStr = ch;
        else if (ch === '#') return line.slice(0, i);
      }
    }
    return line;
  }

  // --- Indentation-based block parser ---
  function parseProgram(source) {
    const rawLines = String(source || '').replace(/\r\n/g, '\n').split('\n');
    const lines = [];
    for (let i = 0; i < rawLines.length; i++) {
      const clean = stripComment(rawLines[i]).replace(/\s+$/, '');
      if (!clean.trim()) continue;
      const expanded = clean.replace(/\t/g, '    ');
      const indent = expanded.length - expanded.trimStart().length;
      lines.push({ lineNo: i + 1, indent, text: expanded.trim() });
    }

    let idx = 0;
    function parseBlock(minIndent) {
      const stmts = [];
      while (idx < lines.length && lines[idx].indent >= minIndent) {
        const cur = lines[idx];
        if (cur.indent > minIndent) {
          throw new PyError(cur.lineNo, 'Неожиданный отступ');
        }
        if (/^def\s+([A-Za-z_\u0400-\u04FF][A-Za-z0-9_\u0400-\u04FF]*)\s*\(([^)]*)\)\s*:$/.test(cur.text)) {
          const m = cur.text.match(/^def\s+([A-Za-z_\u0400-\u04FF][A-Za-z0-9_\u0400-\u04FF]*)\s*\(([^)]*)\)\s*:$/);
          const params = m[2].trim() ? m[2].split(',').map(s => s.trim()).filter(Boolean) : [];
          idx++;
          const body = parseChildBlock(cur.indent, cur.lineNo);
          stmts.push({ kind: 'def', name: m[1], params, body, lineNo: cur.lineNo });
        } else if (/^return(?:\s+(.*))?$/.test(cur.text)) {
          const m = cur.text.match(/^return(?:\s+(.*))?$/);
          idx++;
          stmts.push({ kind: 'return', expr: m[1] ? m[1].trim() : null, lineNo: cur.lineNo });
        } else if (/^if\s+(.+):$/.test(cur.text)) {
          const cond = cur.text.match(/^if\s+(.+):$/)[1];
          idx++;
          const body = parseChildBlock(cur.indent, cur.lineNo);
          const branches = [{ cond, body, lineNo: cur.lineNo }];
          let elseBody = [];
          while (idx < lines.length && lines[idx].indent === cur.indent && /^elif\s+(.+):$/.test(lines[idx].text)) {
            const el = lines[idx++];
            branches.push({ cond: el.text.match(/^elif\s+(.+):$/)[1], body: parseChildBlock(el.indent, el.lineNo), lineNo: el.lineNo });
          }
          if (idx < lines.length && lines[idx].indent === cur.indent && /^else\s*:$/.test(lines[idx].text)) {
            const el = lines[idx++];
            elseBody = parseChildBlock(el.indent, el.lineNo);
          }
          stmts.push({ kind: 'if', branches, elseBody, lineNo: cur.lineNo });
        } else if (/^for\s+([A-Za-z_\u0400-\u04FF][A-Za-z0-9_\u0400-\u04FF]*)\s+in\s+(.+):$/.test(cur.text)) {
          const m = cur.text.match(/^for\s+([A-Za-z_\u0400-\u04FF][A-Za-z0-9_\u0400-\u04FF]*)\s+in\s+(.+):$/);
          idx++;
          const body = parseChildBlock(cur.indent, cur.lineNo);
          stmts.push({ kind: 'for', target: m[1], iter: m[2], body, lineNo: cur.lineNo });
        } else if (/^while\s+(.+):$/.test(cur.text)) {
          const cond = cur.text.match(/^while\s+(.+):$/)[1];
          idx++;
          const body = parseChildBlock(cur.indent, cur.lineNo);
          stmts.push({ kind: 'while', cond, body, lineNo: cur.lineNo });
        } else if (cur.text === 'pass') {
          idx++;
          stmts.push({ kind: 'pass', lineNo: cur.lineNo });
        } else if (cur.text === 'break' || cur.text === 'continue') {
          idx++;
          stmts.push({ kind: cur.text, lineNo: cur.lineNo });
        } else {
          idx++;
          stmts.push({ kind: 'simple', text: cur.text, lineNo: cur.lineNo });
        }
      }
      return stmts;
    }

    function parseChildBlock(parentIndent, lineNo) {
      if (idx >= lines.length || lines[idx].indent <= parentIndent) {
        throw new PyError(lineNo, 'После двоеточия ожидается блок с отступом (4 пробела)');
      }
      return parseBlock(lines[idx].indent);
    }

    return parseBlock(0);
  }

  function runPython(source, options) {
    const opts = options || {};
    const maxSteps = opts.maxSteps || 400;
    const output = [];
    const trace = [];
    let steps = 0;

    const builtins = Object.assign({
      print: (...args) => {
        const line = args.map(pyStr).join(' ');
        output.push(line);
        if (opts.onPrint) opts.onPrint(line);
        return null;
      },
      len: (x) => {
        if (typeof x === 'string' || Array.isArray(x)) return x.length;
        if (x instanceof Set) return x.size;
        if (isPlainDict(x)) return Object.keys(x).length;
        throw new PyError(0, 'len() работает со строкой, списком, словарём или множеством');
      },
      int: (x, base) => {
        const b = base === undefined ? 10 : Number(base);
        if (!Number.isInteger(b) || (b !== 0 && (b < 2 || b > 36))) {
          throw new PyError(0, `Некорректная система счисления: ${base}`);
        }
        const s = typeof x === 'string' ? x.trim() : x;
        const v = typeof s === 'number' ? Math.trunc(s) : parseInt(s, b === 0 ? undefined : b);
        if (Number.isNaN(v)) throw new PyError(0, `Нельзя превратить «${x}» в число`);
        return v;
      },
      bin: (x) => {
        const n = Math.trunc(Number(x));
        if (Number.isNaN(n)) throw new PyError(0, `bin() ожидает целое число`);
        return n < 0 ? '-0b' + (-n).toString(2) : '0b' + n.toString(2);
      },
      hex: (x) => {
        const n = Math.trunc(Number(x));
        if (Number.isNaN(n)) throw new PyError(0, `hex() ожидает целое число`);
        return n < 0 ? '-0x' + (-n).toString(16) : '0x' + n.toString(16);
      },
      oct: (x) => {
        const n = Math.trunc(Number(x));
        if (Number.isNaN(n)) throw new PyError(0, `oct() ожидает целое число`);
        return n < 0 ? '-0o' + (-n).toString(8) : '0o' + n.toString(8);
      },
      set: (iter) => {
        if (iter === undefined) return new Set();
        if (typeof iter === 'string') return new Set(iter.split(''));
        if (Array.isArray(iter) || iter instanceof Set) return new Set(iter);
        if (isPlainDict(iter)) return new Set(Object.keys(iter));
        throw new PyError(0, 'set() требует итерируемый объект');
      },
      list: (iter) => {
        if (iter === undefined) return [];
        if (typeof iter === 'string') return iter.split('');
        if (Array.isArray(iter) || iter instanceof Set) return Array.from(iter);
        if (isPlainDict(iter)) return Object.keys(iter);
        throw new PyError(0, 'list() требует итерируемый объект');
      },
      str: (x) => pyStr(x),
      abs: (x) => Math.abs(x),
      min: (...a) => (a.length === 1 && Array.isArray(a[0]) ? Math.min(...a[0]) : Math.min(...a)),
      max: (...a) => (a.length === 1 && Array.isArray(a[0]) ? Math.max(...a[0]) : Math.max(...a)),
      sum: (arr) => Array.isArray(arr) ? arr.reduce((s, v) => s + Number(v), 0) : 0,
      range: (a, b, c) => {
        let start = 0, stop = a, step = 1;
        if (b !== undefined) { start = a; stop = b; }
        if (c !== undefined) step = c;
        if (!Number.isInteger(step) || step === 0) throw new PyError(0, 'Шаг range() не может быть 0');
        const out = [];
        if (step > 0) { for (let k = start; k < stop && out.length < 500; k += step) out.push(k); }
        else { for (let k = start; k > stop && out.length < 500; k += step) out.push(k); }
        return out;
      }
    }, opts.api || {});

    const globalEnv = Object.assign({}, opts.vars || {});
    const ctx = { builtins, globalEnv };

    function tick(lineNo) {
      steps++;
      trace.push(lineNo);
      if (steps > maxSteps) {
        throw new PyError(lineNo, `Превышен лимит CPU (${maxSteps} шагов). Проверь цикл или улучши CPU!`);
      }
    }

    function execBlock(stmts, env) {
      for (let i = 0; i < stmts.length; i++) {
        const st = stmts[i];
        tick(st.lineNo);
        if (st.kind === 'pass') continue;
        if (st.kind === 'break') return { sig: 'break' };
        if (st.kind === 'continue') return { sig: 'continue' };
        if (st.kind === 'return') {
          const val = st.expr !== null ? evalExpr(st.expr, env, ctx, st.lineNo) : null;
          return { sig: 'return', value: val };
        }
        if (st.kind === 'def') {
          const fnBody = st.body;
          const fnParams = st.params;
          env[st.name] = function (...callArgs) {
            const localEnv = Object.create(null);
            for (let p = 0; p < fnParams.length; p++) {
              localEnv[fnParams[p]] = p < callArgs.length ? callArgs[p] : null;
            }
            const res = execBlock(fnBody, localEnv);
            return res && res.sig === 'return' ? res.value : null;
          };
          continue;
        }

        if (st.kind === 'if') {
          let ran = false;
          for (const br of st.branches) {
            if (isTruthy(evalExpr(br.cond, env, ctx, br.lineNo))) {
              ran = true;
              const sig = execBlock(br.body, env);
              if (sig) return sig;
              break;
            }
          }
          if (!ran && st.elseBody.length) {
            const sig = execBlock(st.elseBody, env);
            if (sig) return sig;
          }
        } else if (st.kind === 'for') {
          const iterable = evalExpr(st.iter, env, ctx, st.lineNo);
          let items;
          if (typeof iterable === 'string' || Array.isArray(iterable)) items = iterable;
          else if (iterable instanceof Set) items = Array.from(iterable);
          else if (isPlainDict(iterable)) items = Object.keys(iterable);
          else throw new PyError(st.lineNo, 'Цикл for требует список, строку, словарь, множество или range()');

          for (let k = 0; k < items.length; k++) {
            tick(st.lineNo);
            env[st.target] = items[k];
            const sig = execBlock(st.body, env);
            if (sig && sig.sig === 'break') break;
            if (sig && sig.sig === 'return') return sig;
          }
        } else if (st.kind === 'while') {
          while (isTruthy(evalExpr(st.cond, env, ctx, st.lineNo))) {
            tick(st.lineNo);
            const sig = execBlock(st.body, env);
            if (sig && sig.sig === 'break') break;
            if (sig && sig.sig === 'return') return sig;
          }
        } else if (st.kind === 'simple') {
          const idxAssign = st.text.match(/^([A-Za-z_\u0400-\u04FF][A-Za-z0-9_\u0400-\u04FF]*)\s*\[(.+)\]\s*=(?!=)\s*(.+)$/);
          const aug = !idxAssign && st.text.match(/^([A-Za-z_\u0400-\u04FF][A-Za-z0-9_\u0400-\u04FF]*)\s*(\+=|-=|\*=)\s*(.+)$/);
          const assign = !idxAssign && !aug && st.text.match(/^([A-Za-z_\u0400-\u04FF][A-Za-z0-9_\u0400-\u04FF]*)\s*=(?!=)\s*(.+)$/);
          if (idxAssign) {
            const targetObj = lookupVar(idxAssign[1], env, ctx);
            if (!targetObj.found) throw new PyError(st.lineNo, `Переменная «${idxAssign[1]}» не объявлена`);
            const key = evalExpr(idxAssign[2], env, ctx, st.lineNo);
            const rhs = evalExpr(idxAssign[3], env, ctx, st.lineNo);
            if (Array.isArray(targetObj.value)) {
              const i = key < 0 ? targetObj.value.length + key : key;
              targetObj.value[i] = rhs;
            } else if (isPlainDict(targetObj.value)) {
              targetObj.value[String(key)] = rhs;
            } else {
              throw new PyError(st.lineNo, 'Присваивание по индексу работает со списками и словарями');
            }
          } else if (aug) {
            const name = aug[1];
            const op = aug[2];
            if (!Object.prototype.hasOwnProperty.call(env, name)) {
              throw new PyError(st.lineNo, `Переменная «${name}» не объявлена`);
            }
            const rhs = evalExpr(aug[3], env, ctx, st.lineNo);
            if (op === '+=') env[name] = env[name] + rhs;
            else if (op === '-=') env[name] = env[name] - rhs;
            else if (op === '*=') env[name] = env[name] * rhs;
          } else if (assign) {
            env[assign[1]] = evalExpr(assign[2], env, ctx, st.lineNo);
          } else {
            evalExpr(st.text, env, ctx, st.lineNo);
          }
        }
      }
      return null;
    }

    try {
      const ast = parseProgram(source);
      execBlock(ast, globalEnv);
      return { ok: true, output, env: globalEnv, steps, trace, error: null };
    } catch (err) {
      return {
        ok: false,
        output,
        env: globalEnv,
        steps,
        trace,
        error: err instanceof PyError ? err.message : `Ошибка выполнения: ${err.message}`
      };
    }
  }

  root.PyMini = { runPython, pyStr };
})(typeof window !== 'undefined' ? window : globalThis);
