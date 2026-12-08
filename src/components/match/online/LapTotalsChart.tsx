'use client';

import Highcharts from 'highcharts';
import HighchartsReact from 'highcharts-react-official';
import { AXIS_LABEL_COLOR, GRID_LINE_COLOR } from '@/components/match/charts/raceFrame';
import type { OnlineRoundHistoryPlayer, PlayersById } from '@/types';

const SHOWER_LINE_WIDTH = 4;
const PLAYER_LINE_WIDTH = 2;
const SHOW_LABEL = 'Show';
const MIN_POINTS_TO_DRAW = 2;
const UNKNOWN_PLAYER_NAME = 'Player';
const IDEAL_MARKER_WIDTH = 1;
const IDEAL_MARKER_DASH_STYLE = 'ShortDot';

export interface IdealShowMarker {
  lap: number;
  label: string;
}

interface LapTotalsChartProps {
  players: OnlineRoundHistoryPlayer[];
  showerId: string;
  playersById: PlayersById;
  height?: number;
  idealShow?: IdealShowMarker | null;
}

function pointCountOf(players: OnlineRoundHistoryPlayer[]): number {
  return Math.max(0, ...players.map((player) => player.lapTotals.length));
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
  players,
  showerId,
  playersById,
  height,
  idealShow,
}: LapTotalsChartProps) {
  const pointCount = pointCountOf(players);
  if (pointCount < MIN_POINTS_TO_DRAW) return null;

  const showerTotals = players.find((player) => player.userId === showerId)?.lapTotals ?? [0];
  const showerFinalTotal = finalTotalOf(showerTotals);

  const options: Highcharts.Options = {
    chart: { type: 'line', backgroundColor: 'transparent', height },
    title: { text: undefined },
    credits: { enabled: false },
    tooltip: { shared: true },
    xAxis: {
      categories: lapLabelsFor(pointCount),
      title: { text: 'Lap', style: { color: AXIS_LABEL_COLOR } },
      labels: { style: { color: AXIS_LABEL_COLOR } },
      plotLines: idealShow
        ? [
            {
              value: idealShow.lap - 1,
              color: AXIS_LABEL_COLOR,
              width: IDEAL_MARKER_WIDTH,
              dashStyle: IDEAL_MARKER_DASH_STYLE,
              zIndex: 3,
              label: {
                text: idealShow.label,
                align: 'left',
                rotation: 0,
                style: { color: AXIS_LABEL_COLOR },
              },
            },
          ]
        : [],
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
    series: players.map((player) => ({
      type: 'line',
      name: playersById[player.userId]?.name ?? UNKNOWN_PLAYER_NAME,
      data: player.lapTotals,
      lineWidth: player.userId === showerId ? SHOWER_LINE_WIDTH : PLAYER_LINE_WIDTH,
      marker: { enabled: true, radius: 3 },
    })),
  };

  return <HighchartsReact highcharts={Highcharts} options={options} />;
}
