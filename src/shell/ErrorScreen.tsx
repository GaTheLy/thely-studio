import { RefreshCw, RotateCcw, SquareKanban } from 'lucide-react';
import { isRouteErrorResponse, useRouteError } from 'react-router';
import { useBase } from '../hooks/useBase';
import { Button, Panel, Text } from '../ui';

/**
 * Shown when a screen fails, in place of React Router's developer page. It says what happened
 * in plain words and offers a way on: reload, go to the board, or reset the demo data. The
 * technical details are folded away for when someone needs them.
 */
export function ErrorScreen({ fullPage = false }: { fullPage?: boolean }) {
  const error = useRouteError();
  const base = useBase();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const detail = error instanceof Error ? `${error.message}\n\n${error.stack ?? ''}` : isRouteErrorResponse(error) ? `${error.status} ${error.statusText}` : String(error);
  // Logged so it shows in the console, where a developer would look first.
  if (!notFound) console.error(error);

  return (
    <div className={`flex justify-center ${fullPage ? 'min-h-full items-center bg-bg p-8' : 'pt-12'}`}>
      <div className="flex w-full max-w-ideas flex-col gap-4">
        <Panel>
          <div className="flex flex-col gap-4">
            <Text as="h1" variant="section">{notFound ? "This page doesn't exist" : 'Something went wrong on this page'}</Text>
            <Text tone="secondary">
              {notFound
                ? 'The link may be old, or the piece or idea it pointed to was removed. Your work is all still here.'
                : "Your work is saved on this Mac, so nothing is lost. Reloading usually fixes it. If it keeps happening, resetting the demo data puts the sample studio back as it started."}
            </Text>
            <div className="flex flex-wrap gap-2">
              {!notFound && <Button variant="primary" icon={RefreshCw} onClick={() => location.reload()}>Reload</Button>}
              <Button variant={notFound ? 'primary' : 'default'} icon={SquareKanban} onClick={() => location.assign(`${base}/board`)}>Go to the board</Button>
              {!notFound && <Button variant="ghost" icon={RotateCcw} onClick={() => location.assign(`${base}/board?reset=1`)}>Reset demo data</Button>}
            </div>
            {!notFound && (
              <details>
                <summary className="cursor-pointer"><Text as="span" variant="caption" tone="muted">Details for a developer</Text></summary>
                <pre className="mt-2 max-h-64 overflow-auto rounded-control bg-raised p-3 font-mono text-caption whitespace-pre-wrap text-ink-2">{detail}</pre>
              </details>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
