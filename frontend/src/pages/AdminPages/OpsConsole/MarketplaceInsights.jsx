import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { TextField } from '../../../components/ui/fields/TextField';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import { fetchInsightsOverview } from '../../../api/adminOps';
import { OPS_INSIGHTS_STALE_MS } from '../../../hooks/useOpsQueryDefaults';

const severityVariant = (s) => {
  if (s === 'high') return 'error';
  if (s === 'warning') return 'warning';
  return 'brand';
};

const MarketplaceInsights = () => {
  const navigate = useNavigate();
  const [lng, setLng] = useState('');
  const [lat, setLat] = useState('');
  const [radiusKm, setRadiusKm] = useState('25');
  const [geoQuery, setGeoQuery] = useState({});

  useEffect(() => {
    document.title = 'Marketplace insights | Admin';
  }, []);

  const overviewQuery = useQuery({
    queryKey: ['admin-insights-overview', geoQuery],
    queryFn: () => fetchInsightsOverview(geoQuery),
    staleTime: OPS_INSIGHTS_STALE_MS,
    refetchOnWindowFocus: false,
  });

  const forecast = overviewQuery.data?.data?.forecast || {};
  const quality = overviewQuery.data?.data?.quality || {};
  const geo = overviewQuery.data?.data?.geo || {};

  const applyNearby = () => {
    const next = {};
    if (lng !== '' && lat !== '') {
      next.lng = lng;
      next.lat = lat;
      next.radiusKm = radiusKm || 25;
    }
    setGeoQuery(next);
  };

  return (
    <AdminPage>
      <AdminBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
          { label: 'Marketplace insights' },
        ]}
      />
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-display-xs font-semibold text-fg-primary">Marketplace insights</h1>
          <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
            Forecast demand, quality signals, and suburb coverage. Multi-tenant care records stay deferred.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="md"
          loading={overviewQuery.isFetching}
          onClick={() => overviewQuery.refetch()}
        >
          Refresh
        </Button>
      </header>

      {overviewQuery.isError ? (
        <p className="mb-4 text-body-sm text-fg-error" role="alert">
          Could not load insights.
        </p>
      ) : null}

      {/* Forecast */}
      <section className="mb-8" aria-labelledby="forecast-heading">
        <h2 id="forecast-heading" className="mb-3 text-body-md font-semibold text-fg-primary">
          Forecasting
        </h2>
        <ul className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Open pipeline', value: forecast.summary?.openPipeline },
            { label: 'Avg created / week', value: forecast.summary?.avgJobsCreatedPerWeek },
            { label: 'Avg filled / week', value: forecast.summary?.avgJobsFilledPerWeek },
            {
              label: 'Fill rate',
              value:
                forecast.summary?.fillRatePercent != null
                  ? `${forecast.summary.fillRatePercent}%`
                  : '—',
            },
          ].map((m) => (
            <li
              key={m.label}
              className="rounded-sm border border-border-default bg-bg-primary px-4 py-4"
            >
              <p className="text-body-sm text-fg-secondary">{m.label}</p>
              <p className="mt-1 text-display-xs font-semibold tabular-nums text-fg-primary">
                {overviewQuery.isLoading ? '—' : String(m.value ?? 0)}
              </p>
            </li>
          ))}
        </ul>
        <Table aria-label="Job forecast history" containerClassName="min-h-0">
          <TableHeader>
            <TableRow>
              <TableHead>Week</TableHead>
              <TableHead>Created</TableHead>
              <TableHead>Filled</TableHead>
              <TableHead>Type</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(forecast.history || []).slice(-8).map((h) => (
              <TableRow key={`h-${h.weekStart}`}>
                <TableCell className="tabular-nums text-body-sm">{h.weekStart}</TableCell>
                <TableCell className="tabular-nums text-body-sm">{h.jobsCreated}</TableCell>
                <TableCell className="tabular-nums text-body-sm">{h.jobsFilled}</TableCell>
                <TableCell>
                  <Badge size="lg" fill="subtle" variant="gray">
                    History
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
            {(forecast.forecast?.jobsCreated || []).map((p, i) => (
              <TableRow key={`f-${p.weekStart}`}>
                <TableCell className="tabular-nums text-body-sm">{p.weekStart}</TableCell>
                <TableCell className="tabular-nums text-body-sm">{p.projected}</TableCell>
                <TableCell className="tabular-nums text-body-sm">
                  {forecast.forecast?.jobsFilled?.[i]?.projected ?? '—'}
                </TableCell>
                <TableCell>
                  <Badge size="lg" fill="subtle" variant="brand">
                    Forecast
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
            {!overviewQuery.isLoading &&
            !(forecast.history || []).length &&
            !(forecast.forecast?.jobsCreated || []).length ? (
              <TableRow>
                <TableCell colSpan={4}>No job history yet to forecast.</TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
        <p className="mt-2 text-body-sm text-fg-secondary">
          Method: {forecast.method || 'linear-regression-v1'} (next weeks projected from recent trend).
        </p>
      </section>

      {/* Quality */}
      <section className="mb-8" aria-labelledby="quality-heading">
        <h2 id="quality-heading" className="mb-3 text-body-md font-semibold text-fg-primary">
          Quality insights
        </h2>
        <ul className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: 'Eligible workers',
              value:
                quality.workers?.eligibleRatePercent != null
                  ? `${quality.workers.eligibleRatePercent}%`
                  : '—',
            },
            {
              label: 'Clients match-ready',
              value:
                quality.clients?.readyRatePercent != null
                  ? `${quality.clients.readyRatePercent}%`
                  : '—',
            },
            {
              label: 'Hire snapshot OK',
              value:
                quality.hiring?.snapshotEligibleRatePercent != null
                  ? `${quality.hiring.snapshotEligibleRatePercent}%`
                  : '—',
            },
            {
              label: 'Applicant hire rate',
              value:
                quality.funnel?.hireRatePercent != null
                  ? `${quality.funnel.hireRatePercent}%`
                  : '—',
            },
          ].map((m) => (
            <li
              key={m.label}
              className="rounded-sm border border-border-default bg-bg-primary px-4 py-4"
            >
              <p className="text-body-sm text-fg-secondary">{m.label}</p>
              <p className="mt-1 text-display-xs font-semibold tabular-nums text-fg-primary">
                {overviewQuery.isLoading ? '—' : String(m.value ?? '—')}
              </p>
            </li>
          ))}
        </ul>
        {(quality.insights || []).length > 0 ? (
          <ul className="mb-4 flex flex-col gap-2">
            {quality.insights.map((insight) => (
              <li
                key={insight.code}
                className="flex flex-wrap items-start gap-2 rounded-sm border border-border-default bg-bg-primary px-4 py-3"
              >
                <Badge size="lg" fill="subtle" variant={severityVariant(insight.severity)}>
                  {insight.severity}
                </Badge>
                <p className="min-w-0 flex-1 text-body-sm text-fg-primary">{insight.message}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-4 text-body-sm text-fg-secondary">No quality alerts right now.</p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => navigate('/admin/compliance/workers')}
          >
            Worker compliance
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => navigate('/admin/matching/utilization')}
          >
            Utilization
          </Button>
        </div>
      </section>

      {/* Geo */}
      <section aria-labelledby="geo-heading">
        <h2 id="geo-heading" className="mb-3 text-body-md font-semibold text-fg-primary">
          Advanced geo
        </h2>
        <ul className="mb-4 grid gap-3 sm:grid-cols-3">
          {[
            {
              label: 'Workers with coordinates',
              value: geo.geoCoverage?.workersWithCoordinates,
            },
            {
              label: 'Workers without coordinates',
              value: geo.geoCoverage?.workersWithoutCoordinates,
            },
            {
              label: 'Open jobs with coordinates',
              value: geo.geoCoverage?.openJobsWithCoordinates,
            },
          ].map((m) => (
            <li
              key={m.label}
              className="rounded-sm border border-border-default bg-bg-primary px-4 py-4"
            >
              <p className="text-body-sm text-fg-secondary">{m.label}</p>
              <p className="mt-1 text-display-xs font-semibold tabular-nums text-fg-primary">
                {overviewQuery.isLoading ? '—' : String(m.value ?? 0)}
              </p>
            </li>
          ))}
        </ul>

        <div className="mb-4 grid gap-3 sm:grid-cols-4">
          <TextField
            label="Longitude"
            value={lng}
            onChange={(e) => setLng(e.target.value)}
            placeholder="151.2093"
          />
          <TextField
            label="Latitude"
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            placeholder="-33.8688"
          />
          <TextField
            label="Radius (km)"
            type="number"
            value={radiusKm}
            onChange={(e) => setRadiusKm(e.target.value)}
          />
          <div className="flex items-end">
            <Button type="button" variant="secondary" size="md" className="h-12" onClick={applyNearby}>
              Find nearby workers
            </Button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 text-body-sm font-semibold text-fg-primary">Coverage gaps</h3>
            <Table aria-label="Suburb coverage gaps">
              <TableHeader>
                <TableRow>
                  <TableHead>Suburb</TableHead>
                  <TableHead>Open jobs</TableHead>
                  <TableHead>Workers</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(geo.coverageGaps || []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3}>No suburb gaps in top open-job areas.</TableCell>
                  </TableRow>
                ) : (
                  (geo.coverageGaps || []).map((g) => (
                    <TableRow key={g.suburb}>
                      <TableCell className="text-body-sm">
                        {g.suburb}
                        {g.state ? `, ${g.state}` : ''}
                      </TableCell>
                      <TableCell className="tabular-nums text-body-sm">{g.openJobs}</TableCell>
                      <TableCell className="tabular-nums text-body-sm">{g.workers}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div>
            <h3 className="mb-2 text-body-sm font-semibold text-fg-primary">Top worker suburbs</h3>
            <Table aria-label="Top worker suburbs">
              <TableHeader>
                <TableRow>
                  <TableHead>Suburb</TableHead>
                  <TableHead>Workers</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(geo.topWorkerSuburbs || []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={2}>No suburb data yet.</TableCell>
                  </TableRow>
                ) : (
                  (geo.topWorkerSuburbs || []).slice(0, 10).map((s) => (
                    <TableRow key={s.suburb}>
                      <TableCell className="text-body-sm">{s.suburb}</TableCell>
                      <TableCell className="tabular-nums text-body-sm">{s.workers}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        {geo.nearby?.query ? (
          <div className="mt-6">
            <h3 className="mb-2 text-body-sm font-semibold text-fg-primary">
              Nearby workers ({geo.nearby.query.radiusKm} km)
            </h3>
            <Table aria-label="Nearby workers">
              <TableHeader>
                <TableRow>
                  <TableHead>Worker</TableHead>
                  <TableHead>Suburb</TableHead>
                  <TableHead>Slots</TableHead>
                  <TableHead>Eligible</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(geo.nearby.workers || []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4}>No geocoded workers in this radius.</TableCell>
                  </TableRow>
                ) : (
                  (geo.nearby.workers || []).map((w) => (
                    <TableRow key={w.workerProfileId}>
                      <TableCell className="text-body-sm">{w.name}</TableCell>
                      <TableCell className="text-body-sm">{w.suburb || '—'}</TableCell>
                      <TableCell className="tabular-nums text-body-sm">{w.slotCount}</TableCell>
                      <TableCell>
                        {w.eligible == null ? (
                          <Badge size="lg" fill="subtle" variant="gray">
                            Unknown
                          </Badge>
                        ) : (
                          <Badge
                            size="lg"
                            fill="subtle"
                            variant={w.eligible ? 'success' : 'error'}
                          >
                            {w.eligible ? 'Yes' : 'No'}
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        ) : null}
      </section>
    </AdminPage>
  );
};

export default MarketplaceInsights;
