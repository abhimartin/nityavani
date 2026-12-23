/**
 * CloudFront viewer-request function (cloudfront-js-2.0). Three jobs, in order:
 *
 * 1. Canonical host. nithyavani.rolledoff.com (the other common spelling) answers with
 *    a 301 to the same path on nityavani.rolledoff.com, query string kept. One
 *    distribution and one certificate serve both, so the redirect costs nothing extra
 *    and the alternate host can never serve a second copy of the site (duplicate
 *    content, split bookmarks, a second origin for the service worker).
 *
 * 2. Verse pages. /v/<track>/<slug> is a real prerendered file, /v/<track>/<slug>.html,
 *    with the verse and its Open Graph tags for crawlers and link previews. A trailing
 *    slash is the same page.
 *
 * 3. App routes. Any other path without a file extension (/tracks, /progress...) gets
 *    index.html; the app routes client-side. Paths with an extension keep their real
 *    path, so a missing asset stays a real 404 rather than HTML served as a script.
 *
 * This replaces custom_error_response, which is distribution-wide and would turn every
 * future /api error into an HTML 200 (the quiz learned that in production).
 */
var CANONICAL = 'nityavani.rolledoff.com';
var REDIRECT_HOSTS = { 'nithyavani.rolledoff.com': true };
var VERSE = /^\/v\/([a-z0-9][a-z0-9-]{0,40})\/([a-z0-9][a-z0-9.-]{0,80})\/?$/;

function queryString(qs) {
  var parts = [];
  for (var key in qs) {
    if (!Object.prototype.hasOwnProperty.call(qs, key)) continue;
    var v = qs[key];
    if (v.multiValue) {
      for (var i = 0; i < v.multiValue.length; i++) parts.push(key + '=' + v.multiValue[i].value);
    } else {
      parts.push(v.value === '' ? key : key + '=' + v.value);
    }
  }
  return parts.length ? '?' + parts.join('&') : '';
}

function handler(event) {
  var request = event.request;
  var host = request.headers.host ? request.headers.host.value.toLowerCase() : '';

  if (Object.prototype.hasOwnProperty.call(REDIRECT_HOSTS, host)) {
    return {
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: {
        location: { value: 'https://' + CANONICAL + request.uri + queryString(request.querystring || {}) },
        'cache-control': { value: 'public, max-age=86400' },
      },
    };
  }

  var uri = request.uri;
  var verse = VERSE.exec(uri);
  if (verse && !/\.html$/.test(verse[2])) {
    request.uri = '/v/' + verse[1] + '/' + verse[2] + '.html';
    return request;
  }

  // The last path segment decides: a dot there means a file.
  var last = uri.substring(uri.lastIndexOf('/') + 1);
  if (last.indexOf('.') === -1) {
    request.uri = '/index.html';
  }
  return request;
}
