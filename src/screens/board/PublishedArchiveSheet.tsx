import { ArrowUpDown, Calendar, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { PLATFORM_NAMES } from '../../domain/board';
import { datePart } from '../../domain/dates';
import { familyOf, FORMAT_NAMES } from '../../domain/format';
import type { Db, FormatFamily, ISODate, Piece, Platform } from '../../domain/types';
import { Button, EmptyState, FormatIcon, Input, ListGroup, PlatformIcon, Segmented, Select, Sheet, Text } from '../../ui';

type Filter = FormatFamily | 'all';
type SortOrder = 'newest' | 'oldest';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

function publishedDateOf(piece: Piece, db: Db): ISODate {
  const scheduled = Object.values(db.outputs)
    .filter((o) => o.pieceId === piece.id && o.scheduledAt)
    .map((o) => datePart(o.scheduledAt ?? ''))
    .sort()
    .pop();
  return scheduled ?? piece.targetDate ?? '';
}

function formatArchiveDate(iso: ISODate): string {
  if (!iso || iso.length < 10) return 'No date';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${MONTHS[m - 1] ?? ''} ${d}, ${y}`;
}

function monthKeyOf(iso: ISODate): string {
  return iso && iso.length >= 7 ? iso.slice(0, 7) : 'undated';
}

function formatMonthHeading(key: string): string {
  if (key === 'undated') return 'Undated';
  const [y, m] = key.split('-').map(Number);
  if (!y || !m) return key;
  return `${FULL_MONTHS[m - 1] ?? ''} ${y}`;
}

/** Searchable, filterable archive drawer for published pieces older than the 7-day Board window. */
export function PublishedArchiveSheet({
  db,
  pieces,
  open,
  onClose,
}: {
  db: Db;
  pieces: Piece[];
  open: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [format, setFormat] = useState<Filter>('all');
  const [platform, setPlatform] = useState<Platform | 'all'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sort, setSort] = useState<SortOrder>('newest');

  const enriched = useMemo(
    () =>
      pieces.map((piece) => {
        const outputs = Object.values(db.outputs).filter((o) => o.pieceId === piece.id);
        const platforms: Platform[] = [...new Set(outputs.map((o) => o.platform))];
        const date = publishedDateOf(piece, db);
        return {
          piece,
          platforms,
          date,
          dateLabel: formatArchiveDate(date),
          monthKey: monthKeyOf(date),
        };
      }),
    [db, pieces],
  );

  const availablePlatforms = useMemo(() => {
    const set = new Set<Platform>();
    for (const row of enriched) {
      for (const p of row.platforms) set.add(p);
    }
    return [...set];
  }, [enriched]);

  const count = (f: FormatFamily) => pieces.filter((p) => familyOf(p.format) === f).length;
  const q = query.trim().toLowerCase();

  const filtered = useMemo(() => {
    const list = enriched.filter((row) => {
      if (format !== 'all' && familyOf(row.piece.format) !== format) return false;
      if (platform !== 'all' && !row.platforms.includes(platform)) return false;
      if (fromDate && (!row.date || row.date < fromDate)) return false;
      if (toDate && (!row.date || row.date > toDate)) return false;
      if (!q) return true;
      const platformText = row.platforms.map((p) => PLATFORM_NAMES[p].toLowerCase()).join(' ');
      return (
        row.piece.title.toLowerCase().includes(q) ||
        FORMAT_NAMES[row.piece.format].toLowerCase().includes(q) ||
        row.date.includes(q) ||
        row.dateLabel.toLowerCase().includes(q) ||
        platformText.includes(q)
      );
    });
    return [...list].sort((a, b) =>
      sort === 'newest' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date),
    );
  }, [enriched, format, platform, fromDate, toDate, q, sort]);

  // Group filtered pieces by month for scannable browsing.
  const groups = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const row of filtered) {
      const existing = map.get(row.monthKey);
      if (existing) existing.push(row);
      else map.set(row.monthKey, [row]);
    }
    return [...map.entries()];
  }, [filtered]);

  const hasFilters = Boolean(q || format !== 'all' || platform !== 'all' || fromDate || toDate);
  const resetFilters = () => {
    setQuery('');
    setFormat('all');
    setPlatform('all');
    setFromDate('');
    setToDate('');
  };

  return (
    <Sheet open={open} onClose={onClose} title={`Published archive (${pieces.length})`}>
      <div className="flex flex-col gap-4">
        <Text variant="small" tone="muted">
          Pieces leave the Board 7 days after publishing to keep the column clean. Search by title, platform, or date below.
        </Text>

        <div className="flex flex-col gap-2.5">
          <Input
            aria-label="Search archived pieces"
            placeholder="Search title, platform, or date (e.g. Nov, TikTok)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <Segmented<Filter>
            label="Archive format"
            value={format}
            onChange={setFormat}
            options={[
              { value: 'all', label: 'All', count: pieces.length },
              { value: 'video', label: 'Video', count: count('video') },
              { value: 'article', label: 'Article', count: count('article') },
              { value: 'photo', label: 'Photo', count: count('photo') },
            ]}
          />

          {/* Date range + Platform + Sort row */}
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="flex items-center gap-1 text-micro text-ink-3">
                <Calendar className="size-3" aria-hidden="true" />
                From date
              </span>
              <Input
                type="date"
                aria-label="From date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="flex items-center gap-1 text-micro text-ink-3">
                <Calendar className="size-3" aria-hidden="true" />
                To date
              </span>
              <Input
                type="date"
                aria-label="To date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </label>
          </div>

          <div className="flex items-center gap-2">
            {availablePlatforms.length > 1 && (
              <div className="min-w-0 flex-1">
                <Select
                  aria-label="Filter by platform"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as Platform | 'all')}
                >
                  <option value="all">All platforms</option>
                  {availablePlatforms.map((p) => (
                    <option key={p} value={p}>{PLATFORM_NAMES[p]}</option>
                  ))}
                </Select>
              </div>
            )}
            <Button
              size="sm"
              variant="ghost"
              icon={ArrowUpDown}
              onClick={() => setSort((s) => (s === 'newest' ? 'oldest' : 'newest'))}
            >
              {sort === 'newest' ? 'Newest first' : 'Oldest first'}
            </Button>
            {hasFilters && (
              <Button size="sm" variant="ghost" icon={RotateCcw} onClick={resetFilters}>
                Reset
              </Button>
            )}
          </div>

          {hasFilters && (
            <Text variant="caption" tone="muted" mono>
              Showing {filtered.length} of {pieces.length} archived
            </Text>
          )}
        </div>

        {filtered.length === 0 ? (
          <EmptyState>
            {hasFilters ? 'No archived pieces match those filters.' : 'No archived pieces yet.'}
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-5">
            {groups.map(([monthKey, rows]) => (
              <div key={monthKey} className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between px-1">
                  <Text as="h3" variant="caption" tone="muted">{formatMonthHeading(monthKey)}</Text>
                  <Text as="span" variant="caption" tone="faint" mono>{rows.length}</Text>
                </div>
                <ListGroup>
                  {rows.map(({ piece: p, platforms, dateLabel }) => (
                    <Link
                      key={p.id}
                      to={`/pieces/${p.id}/results`}
                      onClick={onClose}
                      className="-mx-4 -my-3 flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-raised"
                    >
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          <FormatIcon format={p.format} />
                          <Text as="span" variant="caption" tone="muted">{FORMAT_NAMES[p.format]}</Text>
                          <Text as="span" variant="caption" tone="muted" mono>· {dateLabel}</Text>
                        </div>
                        <Text as="span" variant="card">{p.title}</Text>
                      </div>
                      {platforms.length > 0 && (
                        <div className="flex shrink-0 items-center gap-1 pt-0.5">
                          {platforms.map((pl) => (
                            <span
                              key={pl}
                              title={PLATFORM_NAMES[pl]}
                              aria-label={PLATFORM_NAMES[pl]}
                              className="inline-flex size-6 items-center justify-center rounded-chip bg-raised shadow-ring"
                            >
                              <PlatformIcon platform={pl} size={13} />
                            </span>
                          ))}
                        </div>
                      )}
                    </Link>
                  ))}
                </ListGroup>
              </div>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}
