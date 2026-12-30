// Draws an ASCII field's grid on the graphics card: the cells go up as a tiny texture (one byte each)
// and one rectangle covers the canvas, each pixel looking its glyph up in the atlas. Copying the cells
// one by one on a 2D canvas is thousands of commands a frame, which Chrome then plays back a second time.
// The 2D canvas stays for browsers without a real graphics card behind WebGL (ascii-field.ts).

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
// The same whole-pixel cells as the 2D canvas: cell i starts at round(i * step).
const FRAG = `precision highp float;
uniform sampler2D cells, atlas;
uniform vec2 grid, tile, sheet;
uniform float step_, height, glyphs;
void main(){
  vec2 px = floor(vec2(gl_FragCoord.x, height - gl_FragCoord.y));
  vec2 at = vec2(ceil((px.x + .5) / step_) - 1., floor(px.y / tile.y));
  float code = floor(texture2D(cells, (at + .5) / grid).r * 255. + .5) - 1.;
  if (code < 0.) { gl_FragColor = vec4(0.); return; }
  float layer = floor((code + .5) / glyphs);
  vec2 in_ = vec2(px.x - floor(at.x * step_ + .5), px.y - at.y * tile.y);
  gl_FragColor = texture2D(atlas, (vec2(code - layer * glyphs, layer) * tile + in_ + .5) / sheet);
}`;

export type Sheet = { atlas: HTMLCanvasElement; tileW: number; tileH: number; glyphs: number; step: number; cols: number; rows: number };

export class GlGrid {
  private at: Record<string, WebGLUniformLocation | null> = {};
  private cols = 0;
  private rows = 0;
  private program: WebGLProgram | null = null;
  /** Whether it can be used. Until then, even resizing the canvas would wait for the compiler. */
  ready = false;

  /** Null where WebGL is missing or done in software, with the canvas still free for 2D. Calls `start` when
   *  it's ready, and again if the graphics card has forgotten everything. */
  static on(canvas: HTMLCanvasElement, start: () => void) {
    const gl = canvas.getContext('webgl', { antialias: false, depth: false, failIfMajorPerformanceCaveat: true, powerPreference: 'low-power' });
    return gl && new GlGrid(gl, canvas, start);
  }

  private constructor(private gl: WebGLRenderingContext, canvas: HTMLCanvasElement, private start: () => void) {
    this.compile();
    // Phones take the context away from pages in the background, and give it back empty.
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => this.compile());
  }

  // The graphics driver can take 100 ms and more to compile, and the first use of the program waits for it.
  // Where the browser can say when it's done, the page carries on until then.
  private compile() {
    const { gl } = this;
    this.ready = false;
    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    const program = (this.program = gl.createProgram()!);
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, 'p');
    gl.linkProgram(program);
    const look = () => {
      if (gl.isContextLost() || program !== this.program) return; // compiled again when it's back
      if (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) return void setTimeout(look, 16);
      this.setUp(program);
      this.ready = true;
      this.start();
    };
    setTimeout(look);
  }

  private setUp(program: WebGLProgram) {
    const { gl } = this;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const name of ['cells', 'atlas', 'grid', 'tile', 'sheet', 'step_', 'height', 'glyphs']) this.at[name] = gl.getUniformLocation(program, name);
    ['atlas', 'cells'].forEach((name, unit) => {
      gl.uniform1i(this.at[name], unit);
      gl.activeTexture(gl.TEXTURE0 + unit); // the cells' last, so it's the one `draw` fills
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
    });
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }

  /** A new size, font or set of colours. */
  use({ atlas, tileW, tileH, glyphs, step, cols, rows }: Sheet) {
    const { gl, at } = this;
    this.cols = cols;
    this.rows = rows;
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.uniform2f(at.grid, cols, rows);
    gl.uniform2f(at.tile, tileW, tileH);
    gl.uniform2f(at.sheet, atlas.width, atlas.height);
    gl.uniform1f(at.step_, step);
    gl.uniform1f(at.height, gl.canvas.height);
    gl.uniform1f(at.glyphs, glyphs);
    gl.activeTexture(gl.TEXTURE0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, cols, rows, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, null);
  }

  draw(cells: Uint8Array) {
    const { gl } = this;
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.cols, this.rows, gl.LUMINANCE, gl.UNSIGNED_BYTE, cells);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
