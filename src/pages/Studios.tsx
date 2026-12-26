import { useTitle } from '../ui/parts.tsx';

const SAMPLE = `{
  "name": "Wattle Yard",
  "city": "Melbourne",
  "latitude": -37.81,
  "longitude": 144.96,
  "bearing": -8,
  "floors": ["ground", "typical", "typical", …],
  "layouts": {
    "typical": {
      "units": [{
        "key": "A",
        "rooms": [{
          "name": "Living room and kitchen",
          "rect": [0, 0, 7, 5.4],
          "windows": [["n", 0.8, 5.2]]
        }, …]
      }]
    }
  }
}`;

export function Studios() {
  useTitle('For 3D studios | Storeysun');
  return (
    <main className="page guide">
      <h1>Turn a floor plan into a building people can explore.</h1>
      <p className="lead">
        For studios that already make the drawings and want something buyers can open on a phone. The code is free to use, under
        the MIT licence.
      </p>
      <ol>
        <li>
          <h2>Write down the plan</h2>
          <p>
            One text file holds the building: where it stands, which way it faces, and each room as a rectangle in metres with its
            windows and doors. A floor that repeats is written once.
          </p>
        </li>
        <li>
          <h2>Add the neighbours</h2>
          <p>
            Each building nearby is a box with a height. They block the sun and fill the view, so measure the ones to the sunny
            side with care.
          </p>
        </li>
        <li>
          <h2>Check it</h2>
          <p>
            One command tests the file: rooms fill the floor with no gaps, windows sit in outside walls, and you can walk from the
            lift to every room. The walls, balconies, furniture, sun hours, search and price list all come from the file.
          </p>
        </li>
        <li>
          <h2>Put it online</h2>
          <p>It runs on Cloudflare’s free plan. A client’s project should run on the client’s own account.</p>
        </li>
      </ol>
      <pre aria-label="Part of a building file">
        <code>{SAMPLE}</code>
      </pre>
      <p>
        <a href="/?building=wattle-yard">Wattle Yard</a> was made this way: its file was added and no code changed. The{' '}
        <a href="https://github.com/Bhargav-Ponkiya/storeysun/blob/main/docs/add-a-building.md">full guide</a> explains every
        field.
      </p>
      <h2>What it does not do</h2>
      <p>
        No curved walls, sloping roofs or imported models yet. It counts direct sun under a clear sky, which is not a
        planning-grade daylight study. It makes no claim about sale prices.
      </p>
      <section className="contact">
        <h2>Want this for your building?</h2>
        <p>
          I’m Bhargav Ponkiya, and I made Storeysun.{' '}
          <a href="https://bhargav-ponkiya-dev.vercel.app">Tell me what you’re building</a>. To see how fast it runs on your
          phone, open it <a href="/?rate">with the frame rate showing</a>.
        </p>
      </section>
    </main>
  );
}
