(function () {
  "use strict";

  var Utils = window.DroneUtils;
  var palette = ["#22c55e", "#0ea5e9", "#f59e0b", "#ef4444", "#14b8a6", "#64748b", "#a855f7", "#f97316"];

  function clear(element) {
    if (element) element.innerHTML = "";
  }

  function renderBarChart(targetId, entries, options) {
    var target = Utils.byId(targetId);
    if (!target) return;
    clear(target);
    var data = (entries || []).slice(0, (options && options.limit) || 12);
    if (!data.length) {
      target.innerHTML = '<p class="empty">尚無資料</p>';
      return;
    }
    var max = Math.max.apply(
      null,
      data.map(function (item) {
        return Number(item.value) || 0;
      })
    );
    var rows = data
      .map(function (item, index) {
        var value = Number(item.value) || 0;
        var width = max ? Math.max(5, Math.round((value / max) * 100)) : 0;
        return (
          '<div class="bar-row">' +
          '<span class="bar-label" title="' +
          Utils.escapeHtml(item.label) +
          '">' +
          Utils.escapeHtml(item.label) +
          "</span>" +
          '<div class="bar-track"><span class="bar-fill" style="width:' +
          width +
          "%;background:" +
          palette[index % palette.length] +
          '"></span></div>' +
          '<strong class="bar-value">' +
          Utils.escapeHtml(value) +
          "</strong>" +
          "</div>"
        );
      })
      .join("");
    target.innerHTML = '<div class="bar-chart">' + rows + "</div>";
  }

  function renderDonutChart(targetId, entries, options) {
    var target = Utils.byId(targetId);
    if (!target) return;
    clear(target);
    var data = entries || [];
    var total = data.reduce(function (sum, item) {
      return sum + (Number(item.value) || 0);
    }, 0);
    if (!total) {
      target.innerHTML = '<p class="empty">尚無資料</p>';
      return;
    }
    var radius = 46;
    var circumference = 2 * Math.PI * radius;
    var offset = 0;
    var circles = data
      .map(function (item, index) {
        var value = Number(item.value) || 0;
        var length = (value / total) * circumference;
        var circle =
          '<circle r="' +
          radius +
          '" cx="60" cy="60" fill="transparent" stroke="' +
          palette[index % palette.length] +
          '" stroke-width="18" stroke-dasharray="' +
          length +
          " " +
          (circumference - length) +
          '" stroke-dashoffset="' +
          -offset +
          '" />';
        offset += length;
        return circle;
      })
      .join("");
    var legend = data
      .map(function (item, index) {
        return (
          '<span><i style="background:' +
          palette[index % palette.length] +
          '"></i>' +
          Utils.escapeHtml(item.label) +
          " " +
          Utils.escapeHtml(item.value) +
          "</span>"
        );
      })
      .join("");
    target.innerHTML =
      '<div class="donut-wrap"><svg viewBox="0 0 120 120" role="img" aria-label="' +
      Utils.escapeHtml((options && options.label) || "donut chart") +
      '">' +
      '<circle r="' +
      radius +
      '" cx="60" cy="60" fill="transparent" stroke="var(--chart-track)" stroke-width="18" />' +
      circles +
      '<text x="60" y="57" text-anchor="middle" class="donut-total">' +
      total +
      '</text><text x="60" y="74" text-anchor="middle" class="donut-caption">筆</text></svg>' +
      '<div class="chart-legend">' +
      legend +
      "</div></div>";
  }

  function renderGauge(targetId, percent, label) {
    var target = Utils.byId(targetId);
    if (!target) return;
    var safePercent = Utils.clamp(percent, 0, 100);
    var radius = 48;
    var circumference = 2 * Math.PI * radius;
    var dash = (safePercent / 100) * circumference;
    target.innerHTML =
      '<div class="gauge-wrap"><svg viewBox="0 0 128 128" role="img" aria-label="' +
      Utils.escapeHtml(label || "完成率") +
      '">' +
      '<circle cx="64" cy="64" r="' +
      radius +
      '" fill="transparent" stroke="var(--chart-track)" stroke-width="14" />' +
      '<circle cx="64" cy="64" r="' +
      radius +
      '" fill="transparent" stroke="var(--accent)" stroke-width="14" stroke-linecap="round" transform="rotate(-90 64 64)" stroke-dasharray="' +
      dash +
      " " +
      (circumference - dash) +
      '" />' +
      '<text x="64" y="62" text-anchor="middle" class="gauge-value">' +
      safePercent +
      '%</text><text x="64" y="80" text-anchor="middle" class="gauge-label">' +
      Utils.escapeHtml(label || "完成率") +
      "</text></svg></div>";
  }

  function renderDistribution(targetId, entries) {
    var target = Utils.byId(targetId);
    if (!target) return;
    clear(target);
    var data = entries || [];
    var total = data.reduce(function (sum, item) {
      return sum + (Number(item.value) || 0);
    }, 0);
    if (!total) {
      target.innerHTML = '<p class="empty">尚無資料</p>';
      return;
    }
    var segments = data
      .map(function (item, index) {
        var value = Number(item.value) || 0;
        var width = Math.max(4, (value / total) * 100);
        return (
          '<span style="width:' +
          width +
          "%;background:" +
          palette[index % palette.length] +
          '" title="' +
          Utils.escapeHtml(item.label + " " + value) +
          '"></span>'
        );
      })
      .join("");
    var legend = data
      .map(function (item, index) {
        return (
          '<span><i style="background:' +
          palette[index % palette.length] +
          '"></i>' +
          Utils.escapeHtml(item.label) +
          " " +
          Utils.escapeHtml(item.value) +
          "</span>"
        );
      })
      .join("");
    target.innerHTML = '<div class="stacked-bar">' + segments + '</div><div class="chart-legend">' + legend + "</div>";
  }

  function renderWeightChart(targetId, types) {
    var target = Utils.byId(targetId);
    if (!target) return;
    var rows = (types || [])
      .filter(function (type) {
        return type.id !== "type-organization";
      })
      .map(function (type, index) {
        var max = type.maxWeight == null ? 16000 : type.maxWeight;
        var width = Math.min(100, Math.max(10, (max / 16000) * 100));
        var range = type.maxWeight == null ? type.minWeight + "g 以上" : type.minWeight + "g - " + type.maxWeight + "g";
        return (
          '<div class="weight-row"><div><strong>' +
          Utils.escapeHtml(type.name) +
          "</strong><span>" +
          Utils.escapeHtml(range) +
          '</span></div><div class="weight-track"><span style="width:' +
          width +
          "%;background:" +
          palette[index % palette.length] +
          '"></span></div></div>'
        );
      })
      .join("");
    target.innerHTML = '<div class="weight-chart">' + rows + "</div>";
  }

  window.DroneCharts = {
    renderBarChart: renderBarChart,
    renderDonutChart: renderDonutChart,
    renderGauge: renderGauge,
    renderDistribution: renderDistribution,
    renderWeightChart: renderWeightChart
  };
})();
