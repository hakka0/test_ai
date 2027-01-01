// Offline rasterizer for the existing Yuuka posed-vertex cache.
// Each input frame already contains the whole animated model in world space.
// stdout is a stream of 1536x1024 RGBA sheets, one per 30 Hz sample.
#include <algorithm>
#include <cmath>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <vector>
using namespace std;
struct V {
  float x, y, z, nx, ny, nz;
};
struct UV {
  float u, v;
};
struct Tri {
  int a, b, c, m;
};
struct C {
  unsigned char r, g, b, a;
};
struct Tex {
  int w, h;
  vector<C> px;
  C get(float u, float v) const {
    int x = int((u - floor(u)) * w), y = int((v - floor(v)) * h);
    return px[(y % h) * w + (x % w)];
  }
};
Tex tex[14];
struct Pixel {
  float z;
  C col;
};
constexpr int W = 512;
static Pixel pix[W * W];
static C sheet[2 * W][3 * W];
int byteval(float x) { return max(0, min(255, int(x + .5f))); }
C rgb(float r, float g, float b) {
  return C{(unsigned char)byteval(r), (unsigned char)byteval(g), (unsigned char)byteval(b), 255};
}
vector<Tri> tris;
vector<UV> uv;
C shade(int m, float u, float v, float nx, float ny, float nz) {
  if (m == 3)
    return {36, 24, 59, 255};
  // Baked material indices differ from texture indices for eyes and props.
  constexpr int texture[] = {0, 1, 2, 0, 4, 5, 6, 7, 8, 9, 10, 3, 11, 12, 13};
  C p = tex[texture[m]].get(u, v);
  if (m >= 4 && m <= 11 && p.a < 110)
    return {0, 0, 0, 0};
  float light = -nx * .3 + ny * .71 + nz * .52;
  float k = light < -.2 ? .76 : (light < .11 ? .87 : light > .84 ? 1.05 : 1);
  if (m == 1 || (m >= 4 && m <= 11))
    k = 1;
  if (m == 14)
    return {36, 209, 255, 255};
  if (m == 2 && p.b > p.r * 1.15 && p.b > 65) {
    float val = (p.r + p.g + p.b) / 3.f;
    float s = light > .64 ? 1.12 : light > .22 ? 1 : light > -.28 ? .87 : .72;
    float rim = clamp(1.f - abs(nz) * 2.3f, 0.f, 1.f);
    return rgb((val * 1.11 + 13 * rim) * s, (val * .77 + 6 * rim) * s, (val * 1.45 + 14 * rim) * s);
  }
  if (m == 1)
    return rgb(p.r * 1.01, p.g * .983, p.b * .975);
  if (m == 0 && p.r < 94 && p.b < 110)
    return rgb(p.r * .85 * k + 3, p.g * .9 * k + 2, p.b * 1.11 * k + 12);
  if (m == 11 && p.b > p.r * 1.15)
    return rgb(p.r * 1.06, p.g * .83, p.b * 1.12);
  return rgb(p.r * k, p.g * k, p.b * k);
}
struct Center {
  float x, y, z, hx, hy, hz, calc;
};
void draw(vector<V> v, int side, int col, float yaw, Center o) {

  const float turn = yaw + side * 3.141592653589793, si = sin(turn), co = cos(turn), elev = .182,
              ce = cos(elev), se = sin(elev);
  const float scale = W * (.728f);
  for (auto &a : v) {
    float x = a.x, y = a.y, z = a.z, nx = a.nx, ny = a.ny, nz = a.nz;
    float zc = z * co + x * si;
    a.x = W * .5 + scale * (x * co - z * si);
    a.y = W * .875 - scale * (ce * y - se * zc);
    a.z = ce * zc + se * y;
    a.nx = nx * co - nz * si;
    a.ny = ny * ce - se * (nz * co + nx * si);
    a.nz = ny * se + ce * (nz * co + nx * si);
  }
  for (auto &p : pix)
    p.z = -20;
  for (auto [ia, ib, ic, m] : tris) {
    if (m == 12 && o.calc < .38)
      continue;
    V a = v[ia], b = v[ib], d = v[ic];
    float x1 = b.x - a.x, y1 = b.y - a.y, x2 = d.x - a.x, y2 = d.y - a.y;
    float det = x1 * y2 - x2 * y1;
    if (abs(det) < .0001)
      continue;
    int left = max(0, (int)min({a.x, b.x, d.x})), right = min(W - 1, (int)max({a.x, b.x, d.x})),
        top = max(0, (int)min({a.y, b.y, d.y})), bottom = min(W - 1, (int)max({a.y, b.y, d.y}));
    float inv = 1 / det;
    UV au = uv[ia], bu = uv[ib], du = uv[ic];
    for (int y = top; y <= bottom; y++)
      for (int x = left; x <= right; x++) {
        float dx = x + .5 - a.x, dy = y + .5 - a.y;
        float k = (dx * y2 - dy * x2) * inv, l = (dy * x1 - dx * y1) * inv, h = 1 - k - l;
        if (h < -.00001 || k < -.00001 || l < -.00001)
          continue;
        float z = a.z * h + b.z * k + d.z * l;
        auto &p = pix[x + y * W];
        if (z <= p.z)
          continue;
        C col = shade(m, au.u * h + bu.u * k + du.u * l, au.v * h + bu.v * k + du.v * l,
                      a.nx * h + b.nx * k + d.nx * l, a.ny * h + b.ny * k + d.ny * l,
                      a.nz * h + b.nz * k + d.nz * l);
        if (!col.a)
          continue;
        p = {z, col};
      }
  }
  // Only the final depth buffer contributes to outlines. Hidden geometry
  // and the back of the character never need separate sprites.
  for (int y = 4; y < W - 4; y++)
    for (int x = 4; x < W - 4; x++) {
      auto &p = pix[x + y * W];
      bool edge = false;
      if (p.z < -10) {
        for (int off : {4, -4, 4 * W, -4 * W, 3 * W + 3, 3 * W - 3, -3 * W - 3, -3 * W + 3})
          if (pix[x + y * W + off].z > -10) {
            edge = true;
            break;
          }
        if (!edge)
          continue;
      } else {
        for (int off : {2, -2, 2 * W, -2 * W})
          if (pix[x + y * W + off].z > p.z + .032) {
            edge = true;
            break;
          }
      }
      sheet[side * W + y][col * W + x] = edge ? C{29, 22, 48, 255} : p.col;
    }
}
static_assert(sizeof(Tri) == 16 && sizeof(V) == 24 && sizeof(UV) == 8 && sizeof(C) == 4 &&
              sizeof(Center) == 28);
template <class T> void readData(ifstream &file, T *ptr, size_t n = 1) {
  if (!file.read(reinterpret_cast<char *>(ptr), sizeof(T) * n))
    throw runtime_error("Incomplete pose cache");
}
int main(int argc, char **argv) try {
  if (argc < 4)
    throw runtime_error("Usage: render-yuuka cache-dir yaw-radians clip-id [clip-id ...]");
  filesystem::path root = argv[1];
  float yaw = stof(argv[2]);
  ifstream file(root / "layout", ios::binary);
  int nv, nt;
  readData(file, &nv);
  readData(file, &nt);
  if (nv < 1 || nv > 1000000 || nt < 1 || nt > 2000000)
    throw runtime_error("Invalid layout");
  uv.resize(nv);
  tris.resize(nt);
  readData(file, uv.data(), nv);
  readData(file, tris.data(), nt);
  for (auto t : tris)
    if (min({t.a, t.b, t.c}) < 0 || max({t.a, t.b, t.c}) >= nv || t.m < 0 || t.m > 14)
      throw runtime_error("Invalid mesh");
  for (int i = 0; i < 14; i++) {
    auto &t = tex[i];
    ifstream f(root / "tex" / (to_string(i) + ".bin"), ios::binary);
    readData(f, &t.w);
    readData(f, &t.h);
    if (t.w < 1 || t.w > 8192 || t.h < 1 || t.h > 8192)
      throw runtime_error("Invalid texture");
    t.px.resize(t.w * t.h);
    readData(f, t.px.data(), t.px.size());
  }
  vector<V> buf(nv);
  for (int arg = 3; arg < argc; arg++) {
    string id = to_string(stoi(argv[arg]));
    ifstream in(root / "mesh" / id, ios::binary);
    ifstream centers(root / "mesh" / ("o" + id), ios::binary);
    if (!in || !centers || in.peek() == EOF)
      throw runtime_error("Missing clip " + id);
    while (in.peek() != EOF) {
      readData(in, buf.data(), nv);
      Center o;
      readData(centers, &o);
      for (auto &row : sheet)
        fill(begin(row), end(row), C{});
      for (int side : {0, 1})
        for (int col : {-1, 0, 1})
          draw(buf, side, col + 1, yaw + (side ? 1 : -1) * col * .87, o);
      if (!cout.write(reinterpret_cast<char *>(sheet), sizeof(sheet)))
        throw runtime_error("Cannot write sheet");
    }
  }
  return 0;
} catch (const exception &e) {
  cerr << e.what() << endl;
  return 1;
}
