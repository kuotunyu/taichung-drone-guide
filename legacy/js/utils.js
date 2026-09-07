(function () {
  "use strict";

  function byId(id) {
    return document.getElementById(id);
  }

  function clamp(value, min, max) {
    var number = Number(value);
    if (!Number.isFinite(number)) return min;
    return Math.min(max, Math.max(min, number));
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function normalize(value) {
    return String(value == null ? "" : value).trim().toLowerCase();
  }

  function searchRows(rows, keyword, fields) {
    var q = normalize(keyword);
    if (!q) return rows.slice();
    return rows.filter(function (row) {
      return fields.some(function (field) {
        return normalize(row[field]).indexOf(q) !== -1;
      });
    });
  }

  function compareValues(a, b) {
    if (typeof a === "number" && typeof b === "number") return a - b;
    var textA = String(a == null ? "" : a);
    var textB = String(b == null ? "" : b);
    return textA.localeCompare(textB, "zh-Hant", { numeric: true });
  }

  function sortRows(rows, field, direction) {
    if (!field) return rows.slice();
    var sign = direction === "desc" ? -1 : 1;
    return rows.slice().sort(function (a, b) {
      return compareValues(a[field], b[field]) * sign;
    });
  }

  function paginate(rows, page, pageSize) {
    var total = rows.length;
    var size = Math.max(1, Number(pageSize) || 10);
    var totalPages = Math.max(1, Math.ceil(total / size));
    var safePage = clamp(page, 1, totalPages);
    var start = (safePage - 1) * size;
    return {
      rows: rows.slice(start, start + size),
      page: safePage,
      pageSize: size,
      total: total,
      totalPages: totalPages
    };
  }

  function countBy(rows, field) {
    return rows.reduce(function (acc, row) {
      var key = row[field] == null || row[field] === "" ? "未分類" : row[field];
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
  }

  function sumBy(rows, field) {
    return rows.reduce(function (sum, row) {
      var value = Number(row[field]);
      return sum + (Number.isFinite(value) ? value : 0);
    }, 0);
  }

  function toEntries(counts) {
    return Object.keys(counts).map(function (key) {
      return { label: key, value: counts[key] };
    });
  }

  function downloadCsv(filename, rows, columns) {
    var safeRows = Array.isArray(rows) ? rows : [];
    var safeColumns = Array.isArray(columns) && columns.length
      ? columns
      : Object.keys(safeRows[0] || {});
    var header = safeColumns.map(function (column) {
      return csvCell(column.label || column.key || column);
    });
    var lines = [header.join(",")];
    safeRows.forEach(function (row) {
      lines.push(
        safeColumns
          .map(function (column) {
            var key = column.key || column;
            return csvCell(row[key]);
          })
          .join(",")
      );
    });
    var blob = new Blob(["\ufeff" + lines.join("\n")], {
      type: "text/csv;charset=utf-8;"
    });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename || "export.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function csvCell(value) {
    var text = String(value == null ? "" : value).replace(/"/g, '""');
    return '"' + text + '"';
  }

  function getStorage(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function setStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      // Storage can be unavailable in some privacy modes; the app should keep running.
    }
  }

  function badgeClass(level) {
    if (level === "極高") return "badge danger";
    if (level === "高") return "badge high";
    if (level === "中") return "badge medium";
    return "badge low";
  }

  function boolText(value) {
    return value ? "是" : "否";
  }

  function numberText(value, suffix) {
    var number = Number(value);
    if (!Number.isFinite(number)) return "-";
    return number.toLocaleString("zh-Hant") + (suffix || "");
  }

  function unique(rows, field) {
    return Array.from(
      new Set(
        rows
          .map(function (row) {
            return row[field];
          })
          .filter(function (value) {
            return value != null && value !== "";
          })
      )
    ).sort(function (a, b) {
      return String(a).localeCompare(String(b), "zh-Hant", { numeric: true });
    });
  }

  window.DroneUtils = {
    byId: byId,
    clamp: clamp,
    escapeHtml: escapeHtml,
    searchRows: searchRows,
    sortRows: sortRows,
    paginate: paginate,
    countBy: countBy,
    sumBy: sumBy,
    toEntries: toEntries,
    downloadCsv: downloadCsv,
    getStorage: getStorage,
    setStorage: setStorage,
    badgeClass: badgeClass,
    boolText: boolText,
    numberText: numberText,
    unique: unique
  };
})();
