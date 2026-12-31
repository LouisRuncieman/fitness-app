package com.louisruncieman.fitnessapp;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the web app hand its plan and today's log to the widget. See src/widget/widget.ts. */
@CapacitorPlugin(name = "TrainingWidget")
public class TrainingWidgetPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        // An error here would close the whole app, and a widget is not worth that.
        try {
            TrainingWidget.save(getContext(), call.getString("data"));
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("The widget could not be updated.", error);
        }
    }
}
