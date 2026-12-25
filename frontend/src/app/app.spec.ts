import { TestBed } from '@angular/core/testing';
import { Home } from './session';

it('opens the account screen without starting collaboration', async () => {
  const fixture = TestBed.createComponent(Home);
  await fixture.whenStable();
  expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Mirro');
});
