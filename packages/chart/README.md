# @report-designer/chart

Optional VisActor VChart / VSeed chart rendering and snapshot plugin for **Report Designer**. Omit this package when your application does not need charts to avoid bundling VChart/VSeed.

## Install

```bash
pnpm add @report-designer/chart
```

## Usage

```ts
// Auto-register once at application startup:
import '@report-designer/chart/register';

// Or register manually with disposal support:
import { registerVChartRenderer } from '@report-designer/chart';
const dispose = registerVChartRenderer();
```

## License

MIT
