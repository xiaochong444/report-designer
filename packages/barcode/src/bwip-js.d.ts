declare module 'bwip-js' {
  interface BwipSvgOptions {
    bcid: string;
    text: string;
    scale?: number;
    includetext?: boolean;
    backgroundcolor?: string;
    barcolor?: string;
    paddingwidth?: number;
    paddingheight?: number;
    width?: number;
    height?: number;
  }

  const bwipjs: {
    toSVG: (options: BwipSvgOptions) => string;
  };

  export default bwipjs;
}
