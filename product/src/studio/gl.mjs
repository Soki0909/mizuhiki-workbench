export function program(gl,vertex,fragment){
  const p=gl.createProgram();
  for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,"#version 300 es\nprecision highp float;\n"+source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)&&!gl.isContextLost())throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost())throw new Error(gl.getProgramInfoLog(p));
  const uniforms={}, count=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS)??0;
  for(let i=0;i<count;i++){const name=gl.getActiveUniform(p,i).name;uniforms[name.replace("[0]","")]=gl.getUniformLocation(p,name);}
  return {use:()=>gl.useProgram(p),u:uniforms};
}
/** One triangle over the whole viewport; `uv` runs 0–1. */
export const cover=`out vec2 uv;
void main(){uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(uv*2.-1.,0.,1.);}`;
