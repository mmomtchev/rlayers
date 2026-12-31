import React from 'react';
import {render} from '@testing-library/react';
import {Map, MapBrowserEvent, View} from 'ol';
import {DragBoxEvent} from 'ol/interaction/DragBox';
import {always} from 'ol/events/condition';

import {RContext} from 'rlayers/context';
import RDragZoom from 'rlayers/interaction/RDragZoom';
import RDragBox from 'rlayers/interaction/RDragBox';

describe('drag box events', () => {
    let map: Map;

    beforeEach(() => {
        map = new Map({
            target: document.createElement('div'),
            view: new View({center: [0, 0], resolution: 1}),
            controls: [],
            interactions: []
        });
        map.setSize([100, 100]);
        map.renderSync();
    });

    afterEach(() => map.dispose());

    function pointer(type: string, x: number) {
        const original = new MouseEvent('mousemove') as PointerEvent;
        const event = new MapBrowserEvent(type, map, original);
        event.pixel = [x, x];
        map.handleMapBrowserEvent(event);
    }

    function drag() {
        pointer('pointerdown', 10);
        pointer('pointerdrag', 30);
        pointer('pointerup', 30);
    }

    it('forwards native zoom events and uses the latest callbacks until unmount', () => {
        const ref = React.createRef<RDragZoom>();
        const events: DragBoxEvent[] = [];
        const record = (e: DragBoxEvent) => events.push(e);
        const change = jest.fn();
        const zoom = (end: (e: DragBoxEvent) => void) => (
            <RContext.Provider value={{map}}>
                <RDragZoom
                    ref={ref}
                    condition={always}
                    duration={0}
                    onBoxStart={record}
                    onBoxDrag={record}
                    onBoxEnd={end}
                    onBoxCancel={record}
                    onChange={change}
                />
            </RContext.Provider>
        );
        const {rerender, unmount} = render(zoom(record));
        const interaction = ref.current.ol;
        drag();
        expect(events.map((e) => e.type)).toEqual(['boxstart', 'boxdrag', 'boxend']);
        expect(events[2].target).toBe(interaction);
        expect(interaction.getGeometry().getExtent()).toEqual([-40, 20, -20, 40]);
        expect(map.getView().getResolution()).toBeLessThan(1);
        expect(change).not.toHaveBeenCalled();
        interaction.changed();
        expect(change).toHaveBeenCalledTimes(1);

        const end = jest.fn();
        rerender(zoom(end));
        expect(ref.current.ol).toBe(interaction);
        drag();
        expect(end).toHaveBeenCalledTimes(1);
        expect(end.mock.contexts[0]).toBe(ref.current);
        expect(events.slice(3).map((e) => e.type)).toEqual(['boxstart', 'boxdrag']);

        pointer('pointerdown', 10);
        interaction.setActive(false);
        expect(events.slice(5).map((e) => e.type)).toEqual(['boxstart', 'boxcancel']);
        drag();
        expect(events).toHaveLength(7);
        expect(end).toHaveBeenCalledTimes(1);

        unmount();
        for (const type of ['boxstart', 'boxdrag', 'boxend', 'boxcancel', 'change'])
            expect(interaction.hasListener(type)).toBe(false);
    });

    it('keeps ordinary DragBox selection independent of zoom', () => {
        const end = jest.fn();
        const {unmount} = render(
            <RContext.Provider value={{map}}>
                <RDragBox condition={always} onBoxEnd={end} />
            </RContext.Provider>
        );
        drag();
        expect(end).toHaveBeenCalledTimes(1);
        expect(map.getView().getResolution()).toBe(1);
        unmount();
    });
});
