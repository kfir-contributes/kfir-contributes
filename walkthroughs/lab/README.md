name: Replay the public walkthroughs
on:
  push:
    branches: [ci/replay-public-walkthroughs]

permissions:
  contents: read

jobs:
  replay:
    runs-on: ubuntu-latest
    timeout-minutes: 18
    steps:
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6
        with:
          ref: b892fa9b78501d5c919abdc9628d6dd0a6ab01f2
          path: portfolio
          persist-credentials: false
      - uses: actions/setup-node@249970729cb0ef3589644e2896645e5dc5ba9c38 # v6
        with:
          node-version: '24'
          package-manager-cache: false
      - uses: actions/setup-python@ece7cb06caefa5fff74198d8649806c4678c61a1 # v6
        with:
          python-version: '3.12'
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6
        with:
          repository: kfir-contributes/lark
          ref: 40da0d98096cc9fed89c49b2c4c18c1f5d3c282e
          path: lark-review
          fetch-depth: 10
          persist-credentials: false
      - name: Compare saved token trees, nested groupings and parser behavior on four Lark revisions
        run: python -I -B portfolio/walkthroughs/replay-parses.py lark-review
      - name: Count derivations directly on the original and revised Lark forests
        run: |
          cd lark-review
          echo "2a10eda3b3adbbad4da00b1d1fd02b9b574c8f3ab355b4a7915f0be972b4b9f5  .github/check_forests.py" | sha256sum --check
          before=$(mktemp -d)
          git archive 70bc2f773a047b2212e5af45771e9852b07e73f3 lark | tar -x -C "$before"
          python -IB .github/check_forests.py "$before" --baseline
          python -IB .github/check_forests.py .
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6
        with:
          repository: Leaflet/Leaflet
          ref: d912d524ff5d7d49a3f8ed25b555811393ca2415
          fetch-depth: 2
          path: leaflet
          persist-credentials: false
      - name: Check both WMS protocol versions on each Leaflet revision
        run: |
          git -C leaflet switch --detach fcecf38e383b7ce0e6924ff98d492a9e8f2ac181
          if node portfolio/walkthroughs/wms.mjs leaflet > before.log 2>&1; then
            echo "Expected the original custom CRS example to fail"
            exit 1
          fi
          grep -F 'WMS 1.3.0  bbox=10,15,25,35  expected=15,10,35,25' before.log
          grep -F 'AssertionError' before.log
          node portfolio/walkthroughs/lab/test/wms.mjs leaflet original
          git -C leaflet switch --detach d912d524ff5d7d49a3f8ed25b555811393ca2415
          node portfolio/walkthroughs/wms.mjs leaflet
          node portfolio/walkthroughs/lab/test/wms.mjs leaflet merged
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6
        with:
          repository: kfir-contributes/sqlfluff
          ref: ae54782f3d601739f96ca805d77b0bcf41f5fe54
          fetch-depth: 2
          path: sqlfluff
          persist-credentials: false
      - name: Verify SQL spans and compare 330 commands to PostgreSQL on both revisions
        run: |
          git -C sqlfluff switch --detach 6f8fce85eb6109b22cb1886e396abe9c182415bb
          python -m venv "$RUNNER_TEMP/sql"
          source "$RUNNER_TEMP/sql/bin/activate"
          python -m pip install -q -e ./sqlfluff pglast==8.9
          python portfolio/walkthroughs/database_settings.py before
          python portfolio/walkthroughs/lab/test/replay.py sqlfluff before
          python portfolio/walkthroughs/postgres_reference.py before
          git -C sqlfluff switch --detach ae54782f3d601739f96ca805d77b0bcf41f5fe54
          python portfolio/walkthroughs/database_settings.py after
          python portfolio/walkthroughs/lab/test/replay.py sqlfluff after
          python portfolio/walkthroughs/postgres_reference.py after
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6
        with:
          repository: kfir-contributes/mido
          ref: dd5a2e278e48c6f11e500c80fd888845d5b6c22a
          fetch-depth: 4
          path: mido
          persist-credentials: false
      - name: Reproduce the blocked reader and compare all four versions of the MIDI queue
        run: |
          test "$(git -C mido rev-parse HEAD^)" = "d0fca4224ed522f59aafd901b7ba0ad239399ce9"
          test "$(git -C mido rev-parse HEAD~2)" = "c1cd9e1af5c45e22f6a38540466d5d03c2450609"
          test "$(git -C mido rev-parse HEAD~3)" = "d261ee41db32717fb73dfaa14162159fb6529ef5"
          git -C mido show HEAD:tests/backends/test_rtmidi.py > "$RUNNER_TEMP/test_handoff.py"
          git -C mido switch --detach d261ee41db32717fb73dfaa14162159fb6529ef5
          python -m venv "$RUNNER_TEMP/midi"
          source "$RUNNER_TEMP/midi/bin/activate"
          python -m pip install -q -e ./mido
          test_case=portfolio/walkthroughs/rtmidi_close.py
          python "$test_case" --callbacks original
          if python "$test_case" > original.log 2>&1; then
            echo "Expected a blocked reader on the original code"
            exit 1
          fi
          grep -F 'TimeoutError: A reader is still blocked' original.log
          git -C mido switch --detach c1cd9e1af5c45e22f6a38540466d5d03c2450609
          python "$test_case" --callbacks first
          python "$test_case"
          git -C mido switch --detach d0fca4224ed522f59aafd901b7ba0ad239399ce9
          python "$test_case" --callbacks revised
          python "$test_case"
          python portfolio/walkthroughs/rtmidi_handoff.py before
          python -m pip install -q 'pytest~=7.4.0'
          if python -m pytest -q --color=no --tb=short "$RUNNER_TEMP/test_handoff.py" -k test_close_with_pending_callback > pending.log 2>&1; then
            echo "The previous version should expose a note behind the marker"
            exit 1
          fi
          cat pending.log
          grep -F 'test_close_with_pending_callback[False]' pending.log
          grep -F 'note=60, velocity=64' pending.log
          grep -F '1 failed, 1 passed' pending.log
          git -C mido switch --detach dd5a2e278e48c6f11e500c80fd888845d5b6c22a
          python portfolio/walkthroughs/rtmidi_handoff.py after
          python "$test_case" --callbacks revised
          python "$test_case"
      - name: Run the whole Mido test suite and lint
        working-directory: mido
        run: |
          source "$RUNNER_TEMP/midi/bin/activate"
          python -m pip install -q 'pytest~=7.4.0' 'ruff~=0.1.6'
          python -m pytest -o addopts= --tb=short
          ruff check .
      - name: Compare compiler diagnostics with Ajv across 64 schemas
        working-directory: portfolio/walkthroughs/tagged-schema
        run: |
          npm ci --ignore-scripts --no-audit --no-fund
          npm test
      - name: Reproduce string and mixed cycles, substitute lexical order and test the scalar comparator
        working-directory: portfolio/walkthroughs/natural-order
        run: |
          npm ci --ignore-scripts --no-audit --no-fund
          npm test
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6
        with:
          repository: kfir-contributes/polylabel
          ref: 566e1e556031ababb35e922437e4c70c4660e57e
          fetch-depth: 2
          path: polylabel
          persist-credentials: false
      - name: Check four analytic solutions at three precisions and replay the circles
        working-directory: polylabel
        run: |
          npm ci --ignore-scripts --no-audit --no-fund
          npm test
          git show c42103e00ff06eda287d25a0980541bb107571d9:polylabel.js > before.mjs
          node ../portfolio/walkthroughs/inradius.mjs before.mjs polylabel.js
          if node ../portfolio/walkthroughs/inradius.mjs before.mjs before.mjs > unchanged.log 2>&1; then
            echo "Expected the comparison to reject the unoptimized version."
            exit 1
          fi
          grep -F '834 !== 2' unchanged.log
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6
        with:
          repository: kfir-contributes/turf
          ref: 389ac9c8fa9824693b716ba740074bbe6c8fce53
          fetch-depth: 4
          path: turf
          persist-credentials: false
      - name: Rebuild three Turf versions and check joins at corners and along straight edges
        working-directory: turf
        env:
          PNPM_CONFIG_WORKSPACE_CONCURRENCY: "2"
          PNPM_CONFIG_CHILD_CONCURRENCY: "2"
          HUSKY: "0"
        run: |
          npm install --global --ignore-scripts --no-audit --no-fund pnpm@12.25.1
          git switch --detach a7d3727b49d8cdb9d0ad87fb66dcab6f66abfa12
          pnpm --filter '@turf/line-offset...' install --frozen-lockfile
          pnpm --filter @turf/line-offset build
          dist=packages/turf-line-offset/dist
          cp "$dist/index.js" "$dist/before-1735.mjs"
          git switch --detach 556209452942bd59769c543961aca1597477510f
          pnpm --filter @turf/line-offset build
          cp "$dist/index.js" "$dist/first-join.mjs"
          git switch --detach 389ac9c8fa9824693b716ba740074bbe6c8fce53
          pnpm --filter @turf/line-offset build
          pnpm --filter @turf/line-offset test
          node ../portfolio/walkthroughs/check-straight-offsets.mjs "$dist/first-join.mjs" "$dist/index.js"
          node ../portfolio/walkthroughs/offset.mjs "$dist/before-1735.mjs" "$dist/index.js"
          node ../portfolio/walkthroughs/check-offsets.mjs "$dist/before-1735.mjs" "$dist/index.js"
      - uses: astral-sh/setup-uv@68559e99cc807c1eb7e9238fd43a15bba460eec2 # v10.3.3
        with:
          enable-cache: false
      - name: Compare beets with a reference model over 1,010 album histories
        working-directory: portfolio
        env:
          OPENBLAS_NUM_THREADS: '1'
          UV_CONCURRENT_BUILDS: '2'
          UV_CONCURRENT_INSTALLS: '2'
        run: |
          if uv run --no-project --python 3.12 --isolated --with "beets @ https://github.com/beetbox/beets/archive/53172a1e2ba1b4d9d038b5dc47cbbc7a947af0d7.zip" python -I -B walkthroughs/album_cache.py > "$RUNNER_TEMP/original.txt"; then
            echo "Expected the old album cache to disagree with the model"
            exit 1
          else
            test "$?" -eq 1
          fi
          grep -Fx "62/1010 orders passed" "$RUNNER_TEMP/original.txt"
          grep -F "NotFoundError (604) delete" "$RUNNER_TEMP/original.txt"
          grep -F "AssertionError (344) detach -> load" "$RUNNER_TEMP/original.txt"
          uv run --no-project --python 3.12 --isolated --with "beets @ https://github.com/kfir-contributes/beets/archive/df2a5a2e3f2666ba38c9197323fa4e45c4bb52ed.zip" python -I -B walkthroughs/album_cache.py | tee "$RUNNER_TEMP/fixed.txt"
          grep -Fx "1010/1010 orders passed" "$RUNNER_TEMP/fixed.txt"
          for file in original fixed; do
            grep -Fx "Transaction.query calls: cold=2, warm(200)=0, direct(200)=400, after edit=2" "$RUNNER_TEMP/$file.txt"
          done
          uv run --no-project --python 3.12 --isolated --with "beets @ https://github.com/beetbox/beets/archive/53172a1e2ba1b4d9d038b5dc47cbbc7a947af0d7.zip" python -I -B walkthroughs/lab/test/replay.py beets before
          uv run --no-project --python 3.12 --isolated --with "beets @ https://github.com/kfir-contributes/beets/archive/df2a5a2e3f2666ba38c9197323fa4e45c4bb52ed.zip" python -I -B walkthroughs/lab/test/replay.py beets after

      - name: Interrupt album path rendering in 48 schedules across three beets revisions
        working-directory: portfolio
        env:
          OPENBLAS_NUM_THREADS: '1'
          UV_CONCURRENT_BUILDS: '2'
          UV_CONCURRENT_INSTALLS: '2'
        run: |
          # The first two runs must fail on known filenames, not environment errors.
          if uv run --no-project --python 3.12 --isolated --with "beets @ https://github.com/beetbox/beets/archive/53172a1e2ba1b4d9d038b5dc47cbbc7a947af0d7.zip" python -I -B walkthroughs/album_paths.py > "$RUNNER_TEMP/path-original.txt"; then
            echo "Expected a missing album or mixed filename on the original"
            exit 1
          else
            test "$?" -eq 1
          fi
          cat "$RUNNER_TEMP/path-original.txt"
          grep -Fx "12/48 schedules passed" "$RUNNER_TEMP/path-original.txt"
          grep -F "missing album (24)" "$RUNNER_TEMP/path-original.txt"
          grep -F "mixed fields (12)" "$RUNNER_TEMP/path-original.txt"
          if uv run --no-project --python 3.12 --isolated --with "beets @ https://github.com/kfir-contributes/beets/archive/df2a5a2e3f2666ba38c9197323fa4e45c4bb52ed.zip" python -I -B walkthroughs/album_paths.py > "$RUNNER_TEMP/path-first.txt"; then
            echo "Expected mixed filenames on the first fix"
            exit 1
          else
            test "$?" -eq 1
          fi
          cat "$RUNNER_TEMP/path-first.txt"
          grep -Fx "24/48 schedules passed" "$RUNNER_TEMP/path-first.txt"
          grep -F "mixed fields (24)" "$RUNNER_TEMP/path-first.txt"
          uv run --no-project --python 3.12 --isolated --with "beets @ https://github.com/kfir-contributes/beets/archive/a3d1085a9b23d3397c0c06972213f99186ba1a65.zip" python -I -B walkthroughs/album_paths.py | tee "$RUNNER_TEMP/path-fixed.txt"
          grep -Fx "48/48 schedules passed" "$RUNNER_TEMP/path-fixed.txt"
          uv run --no-project --python 3.12 --isolated --with "beets @ https://github.com/kfir-contributes/beets/archive/a3d1085a9b23d3397c0c06972213f99186ba1a65.zip" python -I -B walkthroughs/album_cache.py | tee "$RUNNER_TEMP/item-fixed.txt"
          grep -Fx "1010/1010 orders passed" "$RUNNER_TEMP/item-fixed.txt"
          grep -Fx "Transaction.query calls: cold=2, warm(200)=0, direct(200)=400, after edit=2" "$RUNNER_TEMP/item-fixed.txt"
          uv run --no-project --python 3.12 --isolated --with "beets @ https://github.com/kfir-contributes/beets/archive/a3d1085a9b23d3397c0c06972213f99186ba1a65.zip" python -I -B walkthroughs/lab/test/replay.py beets after
      - name: Verify the offline viewer against saved results and real library outputs
        working-directory: portfolio/walkthroughs/lab
        env:
          GOMAXPROCS: '2'
        run: |
          npm ci --ignore-scripts --no-audit --no-fund
          npm run check:format
          npm test
          node ../rank-plot.mjs
          node ../parse-plot.mjs
          node test/replay.mjs libraries
          dist=../../../turf/packages/turf-line-offset/dist
          node test/replay.mjs turf "$dist/before-1735.mjs" "$dist/index.js"
          node test/replay.mjs split "$dist/first-join.mjs" "$dist/index.js"
          node test/replay.mjs polylabel ../../../polylabel/before.mjs ../../../polylabel/polylabel.js
          echo "ef452d4afc12394eb9dea2f805f4622215edea2c3ca79ed7f681a9037e12a08b  dist/index.html" | sha256sum --check
      - name: Exercise all eleven chapters offline in Chrome
        working-directory: portfolio/walkthroughs/lab
        run: |
          CHROME_PATH=$(command -v google-chrome)
          export CHROME_PATH
          node test/browser.mjs
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6
        with:
          repository: kfir-contributes/maplibre-gl-js
          ref: 1b3d7d13080b46d163b77d1c7bf8cd2bfdb46965
          path: flight-map
          fetch-depth: 3
          persist-credentials: false
      - uses: actions/setup-node@249970729cb0ef3589644e2896645e5dc5ba9c38 # v6
        with:
          node-version-file: flight-map/.nvmrc
          package-manager-cache: false
      - name: Generate the MapLibre sources for all three builds
        working-directory: flight-map
        run: |
          npm ci --ignore-scripts --no-audit --no-fund
          npm run generate-style-code
          npm run generate-unicode-data
          npm run generate-struct-arrays
          npm run generate-shaders
      - name: Run 210 MapLibre flights and verify the saved positions and diagram
        working-directory: portfolio/walkthroughs/lab
        env:
          GOMAXPROCS: '2'
        run: |
          CHROME_PATH=$(command -v google-chrome)
          export CHROME_PATH
          node test/flight.mjs ../../../flight-map
          node test/flight-chart.mjs

  rolling-ranks:
    runs-on: ubuntu-24.04
    timeout-minutes: 12
    env:
      OMP_NUM_THREADS: "1"
      MKL_NUM_THREADS: "1"
      OPENBLAS_NUM_THREADS: "1"
      UV_CONCURRENT_BUILDS: "1"
      UV_CONCURRENT_INSTALLS: "2"
      UV_CONCURRENT_DOWNLOADS: "2"
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          ref: b892fa9b78501d5c919abdc9628d6dd0a6ab01f2
          path: portfolio
          persist-credentials: false
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          repository: kfir-contributes/bottleneck
          ref: 35a0fe57a84283963f2b581ac72e0988ad3f17a4
          fetch-depth: 0
          path: measurements
          persist-credentials: false
      - uses: astral-sh/setup-uv@1c37ad07a6a961277cf70c0d37d6f313000f5884 # v10.3.0
        with:
          python-version: "3.12"
          enable-cache: false
      - name: Verify measured sources match the three-file feature branch
        working-directory: measurements
        run: |
          parent=e369acbfaeb3bf4c84864a8613f7b1271fb39b74
          patch=c078565f09c4dd040a7e632b034cf51ba2e86c49
          precise=00ff2ff104e75cfaeb5f3225b6c8a88d623af144
          trial=297158f93ef3b51ef01d5abe7f74ed92686048dc
          previous=83525909d6e4233044c7f4242e32fe97593d07e4
          prior=bfaab7e6f050cfb3e19461503b96b904300e24a4
          test "$(git rev-parse HEAD^2)" = "$patch"
          test "$(git rev-parse HEAD^^2)" = "$trial"
          test "$(git rev-parse "$patch^")" = "$precise"
          test "$(git rev-parse "$trial^")" = "$precise"
          test "$(git rev-parse "$precise^")" = "$previous"
          test "$(git rev-parse "$previous^")" = "$prior"
          test "$(git rev-parse "$prior^")" = "$parent"
          git diff --exit-code "$patch" HEAD -- . ':!.github'
          test "$(git diff --name-only "$parent" "$patch" | wc -l)" -eq 3
          python - <<'PY'
          from pathlib import Path
          import json, subprocess
          data = Path('../portfolio/walkthroughs/lab/data')
          timing = json.loads((data / 'rank-times.json').read_text())
          precision = json.loads((data / 'rank-precision.json').read_text())
          def rev(ref):
              return subprocess.check_output(['git', 'rev-parse', ref], text=True).strip()
          sparse = json.loads((data / 'rank-sparse.json').read_text())
          assert sparse['measurementRevision'] == rev('HEAD')
          assert sparse['candidate'] == rev('HEAD^2')
          assert sparse['trial'] == rev('HEAD^^2')
          assert sparse['previous'] == rev('HEAD^2^')
          assert timing['measurementRevision'] == rev('HEAD~3')
          assert timing['candidate'] == precision['previous'] == rev('83525909d6e4233044c7f4242e32fe97593d07e4')
          assert timing['parent'] == rev(timing['candidate'] + '~2')
          assert precision['measurementRevision'] == rev('HEAD~2')
          assert precision['candidate'] == sparse['previous'] == rev('HEAD~2^2') == rev('00ff2ff104e75cfaeb5f3225b6c8a88d623af144')
          PY
          mkdir "$RUNNER_TEMP/upstream" "$RUNNER_TEMP/blocks" "$RUNNER_TEMP/sparse"
          mkdir "$RUNNER_TEMP/precise" "$RUNNER_TEMP/trial"
          git archive "$precise" | tar -x -C "$RUNNER_TEMP/precise"
          git archive "$trial" | tar -x -C "$RUNNER_TEMP/trial"
          git archive "$previous" | tar -x -C "$RUNNER_TEMP/sparse"
          git archive "$prior" | tar -x -C "$RUNNER_TEMP/blocks"
          git archive "$parent" | tar -x -C "$RUNNER_TEMP/upstream"
          uv sync --frozen --no-editable --group test
          uv pip install pandas==3.1.2
          uv pip install --target "$RUNNER_TEMP/before" --no-deps "$RUNNER_TEMP/upstream"
          uv pip install --target "$RUNNER_TEMP/prior" --no-deps "$RUNNER_TEMP/blocks"
          uv pip install --target "$RUNNER_TEMP/previous" --no-deps "$RUNNER_TEMP/sparse"
          uv pip install --target "$RUNNER_TEMP/earlier" --no-deps "$RUNNER_TEMP/precise"
          uv pip install --target "$RUNNER_TEMP/longer" --no-deps "$RUNNER_TEMP/trial"
      - name: Compare the two scan limits and verify the sparse window counts
        working-directory: measurements
        run: |
          set -o pipefail
          .venv/bin/python -I -B .github/rank_few.py "$RUNNER_TEMP/earlier" --trial "$RUNNER_TEMP/longer" | tee "$RUNNER_TEMP/counts.log"
          .venv/bin/python -I -B ../portfolio/walkthroughs/lab/test/sparse.py < "$RUNNER_TEMP/counts.log"
      - name: Test sparse windows, block boundaries, wide counts and pandas agreement
        working-directory: measurements
        run: |
          set -o pipefail
          .venv/bin/python -I -B .github/rank_limits.py "$RUNNER_TEMP/before" "$RUNNER_TEMP/prior" "$RUNNER_TEMP/previous" | tee "$RUNNER_TEMP/precision.log"
          .venv/bin/python -I -B ../portfolio/walkthroughs/lab/test/precision.py < "$RUNNER_TEMP/precision.log"
          .venv/bin/python -I -B .github/rank_windows.py
          .venv/bin/python -I -B .github/rank_profile.py "$RUNNER_TEMP/before"
          cd "$RUNNER_TEMP"
          "$GITHUB_WORKSPACE/measurements/.venv/bin/python" -I -B -m pytest --pyargs bottleneck -q -W error -rx
