package expo.modules.jamvideomerge

import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Android : pas de merge pour l’instant — le caller garde le dernier clip. */
class JamVideoMergeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("JamVideoMerge")

    AsyncFunction("mergeVideos") { _: List<String>, promise: Promise ->
      promise.reject(
        "ERR_MERGE_UNSUPPORTED",
        "Video merge is only supported on iOS in this build.",
        null
      )
    }
  }
}
