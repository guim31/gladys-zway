// -----------------------------------------------------------------------------
// Scene action handlers (manifest `scene_actions`, Gladys 5.1+).
//
// "Activate a Z-Way scene": the scenes of Z-Way (its Scenes app, and the
// scene buttons of its other apps) are toggleButton devices; a Gladys scene
// can activate one by name, without adding it to Gladys. The name accepts
// scene variables, Gladys renders them before the action reaches the
// integration.
// -----------------------------------------------------------------------------

export const SCENE_ACTIONS = {
  async activate_scene(hub, { fields = {} }) {
    const scene = await hub.activateScene(fields.scene);
    return { scene: scene.name };
  },
};
