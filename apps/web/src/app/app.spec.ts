import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { App } from './app';

async function render(status: number, body: object): Promise<string> {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(App);
  TestBed.tick();
  TestBed.inject(HttpTestingController)
    .expectOne('/api/health')
    .flush(body, { status, statusText: String(status) });
  await fixture.whenStable();
  return (fixture.nativeElement as HTMLElement).textContent ?? '';
}

describe('App', () => {
  it('says when the server is working', async () => {
    expect(await render(200, { status: 'ok' })).toContain('are working');
  });

  it('says when the database is down', async () => {
    expect(await render(503, { status: 'error' })).toContain('not reachable');
  });
});
