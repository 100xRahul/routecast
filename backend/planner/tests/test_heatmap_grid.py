import numpy as np
import pytest

from planner.domain import geo, heatmap_grid
from planner.domain.heatmap_grid import Bounds, build_grid

DALLAS_DENVER = [(32.7767, -96.797), (36.0, -100.0), (39.7392, -104.9903)]
BOUNDS = Bounds(west=-105.0, south=32.77, east=-96.79, north=39.74)


@pytest.fixture(scope="module")
def grid():
    return build_grid(BOUNDS, [DALLAS_DENVER], max_cells=450)


def test_cell_cap_and_grid_size_respected(grid):
    assert 0 < len(grid.cells) <= 450
    assert grid.cols <= 120 and grid.rows <= 120
    assert grid.cell_size_m >= heatmap_grid.INITIAL_CELL_M
    assert grid.cells == sorted(set(grid.cells))
    assert len(grid.lons) == grid.cols and len(grid.lats) == grid.rows
    assert max(grid.cells) < grid.cols * grid.rows


def test_rows_are_uniform_in_mercator_y_and_run_north_to_south(grid):
    ys = [geo.mercator_xy(lat, 0.0)[1] for lat in grid.lats]
    steps = np.diff(ys)
    assert np.all(steps < 0)
    assert np.allclose(steps, -grid.cell_size_m, rtol=1e-6)
    xs = [geo.mercator_xy(0.0, lon)[0] for lon in grid.lons]
    assert np.allclose(np.diff(xs), grid.cell_size_m, rtol=1e-6)


def test_outer_bounds_enclose_cell_centres_and_padded_extent(grid):
    b = grid.bounds
    assert b.west < grid.lons[0] and grid.lons[-1] < b.east
    assert b.north > grid.lats[0] and grid.lats[-1] > b.south
    assert b.west <= BOUNDS.west - 0.5 + 1e-9 and b.north >= BOUNDS.north + 0.5 - 1e-9
    # outer edges are one half cell from the outer centres in mercator space
    half = grid.cell_size_m / 2
    assert geo.mercator_xy(0.0, b.east)[0] - geo.mercator_xy(0.0, grid.lons[-1])[
        0
    ] == pytest.approx(half, rel=1e-6)
    assert geo.mercator_xy(b.north, 0.0)[1] - geo.mercator_xy(grid.lats[0], 0.0)[
        1
    ] == pytest.approx(half, rel=1e-6)


def test_corridor_mask_matches_bruteforce_within_50_miles(grid):
    dense = heatmap_grid._densify(DALLAS_DENVER, 1.0)
    inside = set(grid.cells)
    for row in range(0, grid.rows, 3):
        for col in range(0, grid.cols, 3):
            d = min(geo.haversine_miles((grid.lats[row], grid.lons[col]), p) for p in dense)
            idx = row * grid.cols + col
            if d < 49.5:
                assert idx in inside
            elif d > 50.5:
                assert idx not in inside
    for (lat, lon), idx in zip(grid.centers, grid.cells, strict=True):
        assert lat == pytest.approx(grid.lats[idx // grid.cols])
        assert lon == pytest.approx(grid.lons[idx % grid.cols])


def test_small_cap_grows_cells():
    small = build_grid(BOUNDS, [DALLAS_DENVER], max_cells=60)
    assert len(small.cells) <= 60
    assert small.cell_size_m > heatmap_grid.INITIAL_CELL_M * 1.25


def test_huge_extent_is_capped_to_120_cells_per_side():
    cross_country = [(34.0, -118.2), (40.7, -74.0)]
    g = build_grid(Bounds(-118.3, 34.0, -74.0, 40.8), [cross_country], max_cells=450)
    assert g.cols <= 120 and g.rows <= 120 and len(g.cells) <= 450
