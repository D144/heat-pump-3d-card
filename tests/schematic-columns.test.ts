// @vitest-environment node
// Its own file so that it runs beside the other sweeps.
import { expect, it } from 'vitest';
import { layoutColumns } from '../src/schematic/layout-upright';
import { sweep } from './schematic-plants';

it('every_plant_is_drawn_cleanly_in_columns', () => { expect(sweep(layoutColumns)).toEqual([]); }, 90000);
