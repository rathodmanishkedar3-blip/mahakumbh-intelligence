import assert from 'node:assert/strict';
import http from 'node:http';
import { Socket } from 'node:net';
import { Express } from 'express';
import { createApp } from '../app.js';

function injectRequest(
  app: Express,
  method: string,
  path: string,
  body?: unknown,
  token?: string,
): Promise<{ status: number; data: any }> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = `/api${path}`;
    req.headers = {
      host: 'localhost:4000',
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    };

    const payload = body !== undefined ? JSON.stringify(body) : '';
    if (payload) {
      req.headers['content-length'] = String(Buffer.byteLength(payload));
    }

    const res = new http.ServerResponse(req);
    const chunks: Buffer[] = [];

    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = ((chunk: any, ...args: any[]) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return origWrite(chunk, ...args);
    }) as any;

    res.end = ((chunk?: any, ...args: any[]) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const raw = Buffer.concat(chunks).toString('utf8');
      let parsed: any = raw;
      try {
        parsed = JSON.parse(raw);
      } catch {
        // plain text / csv
      }
      resolve({ status: res.statusCode, data: parsed });
      return origEnd(chunk, ...args);
    }) as any;

    res.on('error', reject);
    app(req as any, res as any);

    if (payload) {
      req.push(payload);
    }
    req.push(null);
  });
}

async function runTests() {
  const app = createApp();

  // 1. Health
  const health = await injectRequest(app, 'GET', '/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.demoMode, true);

  // 2. Auth failure & success
  const badLogin = await injectRequest(app, 'POST', '/auth/login', {
    username: 'superadmin',
    password: 'wrong',
  });
  assert.equal(badLogin.status, 401);

  const adminLogin = await injectRequest(app, 'POST', '/auth/login', {
    username: 'superadmin',
    password: 'KumbhAdmin@2027',
  });
  assert.equal(adminLogin.status, 200);
  assert(adminLogin.data.token, 'Token expected');
  const adminToken = adminLogin.data.token as string;

  const obsLogin = await injectRequest(app, 'POST', '/auth/login', {
    username: 'observer_desk',
    password: 'Observe@2027',
  });
  assert.equal(obsLogin.status, 200);
  const obsToken = obsLogin.data.token as string;

  // 3. RBAC enforcement: observer cannot create zone
  const forbiddenZone = await injectRequest(
    app,
    'POST',
    '/zones',
    {
      code: 'Z-99',
      name: 'Unauthorized Zone',
      sector: 'Test',
      description: 'Should fail',
      capacity: 10000,
      responsibleDepartment: 'Test',
      centroidLat: 20.0,
      centroidLng: 73.8,
    },
    obsToken,
  );
  assert.equal(forbiddenZone.status, 403);

  // 4. Dashboard & GIS layers
  const dash = await injectRequest(app, 'GET', '/dashboard/overview', undefined, adminToken);
  assert.equal(dash.status, 200);
  assert(dash.data.kpis.totalZones >= 8);
  assert.equal(dash.data.isSimulated, true);

  const gis = await injectRequest(app, 'GET', '/gis/layers', undefined, adminToken);
  assert.equal(gis.status, 200);
  assert(gis.data.layers.zones.features.length >= 8);
  assert(gis.data.layers.locations.features.length >= 16);

  // 5. Zone CRUD
  const createZone = await injectRequest(
    app,
    'POST',
    '/zones',
    {
      code: 'Z-TEST',
      name: 'Test Sector Alpha (Demo)',
      sector: 'Test Sector',
      description: 'Automated test zone',
      capacity: 25000,
      currentPopulation: 10000,
      responsibleDepartment: 'Test Ops',
      centroidLat: 20.01,
      centroidLng: 73.79,
    },
    adminToken,
  );
  assert.equal(createZone.status, 201);

  const updZone = await injectRequest(
    app,
    'PUT',
    '/zones/Z-TEST',
    { currentPopulation: 23000 },
    adminToken,
  );
  assert.equal(updZone.status, 200);
  assert.equal(updZone.data.zone.densityStatus, 'critical');

  const delZone = await injectRequest(app, 'DELETE', '/zones/Z-TEST', undefined, adminToken);
  assert.equal(delZone.status, 200);

  // 6. Location CRUD
  const createLoc = await injectRequest(
    app,
    'POST',
    '/locations',
    {
      name: 'Test Medical Kiosk (Demo)',
      category: 'medical_camp',
      zoneId: 'Z-01',
      address: 'Test Ghat Road',
      latitude: 20.008,
      longitude: 73.792,
      status: 'operational',
    },
    adminToken,
  );
  assert.equal(createLoc.status, 201);
  const locId = createLoc.data.location.id as string;

  const updLoc = await injectRequest(
    app,
    'PUT',
    `/locations/${locId}`,
    { status: 'limited' },
    adminToken,
  );
  assert.equal(updLoc.status, 200);

  const delLoc = await injectRequest(app, 'DELETE', `/locations/${locId}`, undefined, adminToken);
  assert.equal(delLoc.status, 200);

  // 7. Alert workflow (create -> acknowledge -> assign -> resolve)
  const createAlert = await injectRequest(
    app,
    'POST',
    '/alerts',
    {
      title: 'Automated Test Alert',
      description: 'Testing full alert lifecycle',
      category: 'operational_warning',
      severity: 'high',
      zoneId: 'Z-01',
      locationName: 'Ramkund Demo Point',
      responsibleDepartment: 'Command Ops',
    },
    adminToken,
  );
  assert.equal(createAlert.status, 201);
  const alertId = createAlert.data.alert.id as string;

  const ack = await injectRequest(app, 'POST', `/alerts/${alertId}/acknowledge`, {}, adminToken);
  assert.equal(ack.status, 200);
  assert.equal(ack.data.alert.status, 'acknowledged');

  const assign = await injectRequest(
    app,
    'POST',
    `/alerts/${alertId}/assign`,
    { assignedTo: 'Unit Alpha' },
    adminToken,
  );
  assert.equal(assign.status, 200);
  assert.equal(assign.data.alert.status, 'assigned');

  const resolve = await injectRequest(
    app,
    'POST',
    `/alerts/${alertId}/resolve`,
    { resolutionNotes: 'Verified test completion' },
    adminToken,
  );
  assert.equal(resolve.status, 200);
  assert.equal(resolve.data.alert.status, 'resolved');

  // 8. Analytics & CSV Export
  const analytics = await injectRequest(app, 'GET', '/analytics', undefined, adminToken);
  assert.equal(analytics.status, 200);
  assert(analytics.data.zoneComparison.length >= 8);

  const csv = await injectRequest(app, 'GET', '/analytics/export?type=zones', undefined, adminToken);
  assert.equal(csv.status, 200);
  assert(typeof csv.data === 'string' && csv.data.includes('DEMO MODE'));

  // 9. Facilities 16-Category Directory, CSV Import/Export, Adapters
  const facList = await injectRequest(app, 'GET', '/facilities', undefined, adminToken);
  assert.equal(facList.status, 200);
  assert(Array.isArray(facList.data.facilities) && facList.data.facilities.length >= 20);

  const adapters = await injectRequest(app, 'GET', '/facilities/adapters', undefined, adminToken);
  assert.equal(adapters.status, 200);
  assert.equal(adapters.data.adapters.length, 6);

  // 10. CITILINC Transport
  const transport = await injectRequest(app, 'GET', '/transport', undefined, adminToken);
  assert.equal(transport.status, 200);
  assert(transport.data.stops.length >= 3);
  assert(transport.data.routes.length >= 2);
  assert(transport.data.officialChannels.website.includes('citilinc.nmc.gov.in'));

  // 11. Citizen Incident Reports
  const citList = await injectRequest(app, 'GET', '/citizen-reports', undefined, adminToken);
  assert.equal(citList.status, 200);
  assert(citList.data.reports.length >= 2);

  const citCreate = await injectRequest(
    app,
    'POST',
    '/citizen-reports',
    {
      reporterAlias: 'Automated Volunteer',
      category: 'medical',
      locationName: 'Ramkund Ghat Sector A',
      title: 'Test Volunteer Medical Request',
      description: 'Automated test citizen report submission',
      zoneId: 'Z-01',
    },
    adminToken,
  );
  assert.equal(citCreate.status, 201);

  // 12. Global Search & Documents
  const gSearch = await injectRequest(app, 'GET', '/search?q=trauma', undefined, adminToken);
  assert.equal(gSearch.status, 200);
  assert(gSearch.data.results.length >= 1);

  const docAna = await injectRequest(
    app,
    'POST',
    '/documents/analyze',
    {
      fileName: 'ops-note.txt',
      fileType: 'TXT',
      content: 'Ramkund crowd threshold set to 85%. Medical Desk 108 stationed at Gate 1.',
    },
    adminToken,
  );
  assert.equal(docAna.status, 201);

  // 13. Presentation 12-Slide Data, PPTX & Vector PDF Export
  const presData = await injectRequest(app, 'GET', '/presentation/data', undefined, adminToken);
  assert.equal(presData.status, 200);
  assert.equal(presData.data.slides.length, 12);

  const pptxRes = await injectRequest(app, 'GET', '/presentation/pptx', undefined, adminToken);
  assert.equal(pptxRes.status, 200);
  const pdfRes = await injectRequest(app, 'GET', '/presentation/pdf', undefined, adminToken);
  assert.equal(pdfRes.status, 200);
  assert(typeof pdfRes.data === 'string' && pdfRes.data.includes('%PDF-'));

  console.log('ALL BACKEND API INTEGRATION TESTS PASSED (100%)');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
