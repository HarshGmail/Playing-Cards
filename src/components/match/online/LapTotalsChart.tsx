'use client';

import Highcharts from 'highcharts';
import HighchartsReact from 'highcharts-react-official';
import { AXIS_LABEL_COLOR, GRID_LINE_COLOR } from '@/components/match/charts/raceFrame';
import type { PlayersById } from '@/types';

const CHART_HEIGHT = 180;
const SHOWER_LINE_WIDTH = 4;
const PLAYER_LINE_WIDTH = 2;
const SHOW_LABEL = 'Show';
const MIN_POINTS_TO_DRAW = 2;
const UNKNOWN_PLAYER_NAME = 'Player';

interface LapTotalsChartProps {
  lapTotals: Record<string, number[]>;
  seats: string[];
  showerId: string;
  playersById: PlayersById;
}

function pointCountOf(lapTotals: Record<string, number[]>): number {
  return Math.max(0, ...Object.values(lapTotals).map((totals) => totals.length));
}

function lapLabelsFor(pointCount: number): string[] {
  return Array.from({ length: pointCount }, (_, index) =>
    index === pointCount - 1 ? SHOW_LABEL : String(index + 1)
  );
}

function finalTotalOf(totals: number[]): number {
  return totals[totals.length - 1];
}

export default function LapTotalsChart({
  lapTotals,
  seats,
  showerId,
  playersById,
}: LapTotalsChartProps) {
  const pointCount = pointCountOf(lapTotals);
  if (pointCount < MIN_POINTS_TO_DRAW) return null;

  const showerFinalTotal = finalTotalOf(lapTotals[showerId] ?? [0]);

  const options: Highcharts.Options = {
    chart: { type: 'line', backgroundColor: 'transparent', height: CHART_HEIGHT },
    title: { text: undefined },
    credits: { enabled: false },
    tooltip: { shared: true },
    xAxis: {
      categories: lapLabelsFor(pointCount),
      title: { text: 'Lap', style: { color: AXIS_LABEL_COLOR } },
      labels: { style: { color: AXIS_LABEL_COLOR } },
    },
    yAxis: {
      title: { text: 'Hand total', style: { color: AXIS_LABEL_COLOR } },
      labels: { style: { color: AXIS_LABEL_COLOR } },
      gridLineColor: GRID_LINE_COLOR,
      allowDecimals: false,
      plotLines: [
        {
          value: showerFinalTotal,
          color: AXIS_LABEL_COLOR,
          width: 1,
          dashStyle: 'Dash',
          zIndex: 3,
          label: {
            text: `Show ${showerFinalTotal}`,
            align: 'right',
            style: { color: AXIS_LABEL_COLOR },
          },
        },
      ],
    },
    legend: { itemStyle: { color: AXIS_LABEL_COLOR }, itemHoverStyle: { color: AXIS_LABEL_COLOR } },
    series: seats.map((playerId) => ({
      type: 'line',
      name: playersById[playerId]?.name ?? UNKNOWN_PLAYER_NAME,
      data: lapTotals[playerId] ?? [],
      lineWidth: playerId === showerId ? SHOWER_LINE_WIDTH : PLAYER_LINE_WIDTH,
      marker: { enabled: true, radius: 3 },
    })),
  };

  return <HighchartsReact highcharts={Highcharts} options={options} />;
}
